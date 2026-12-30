'use strict'
let gbpConfig={},gbpReport={},gbpBusy=false,gbpError='',gbpFilter='all',gbpGeneration=0
const gbpPairs=[['phone','gPhone','Phone','phoneNumbers'],['website','gWeb','Website','websiteUri'],['address','gAddress','Address','storefrontAddress']]
function resetGBP(){
 gbpGeneration++
 gbpConfig={};gbpReport={};gbpBusy=false;gbpError='';gbpFilter='all'
}
function gbpIdentity(r){
 return JSON.stringify(['listing','website','url','gWeb','gName','name'].map(k=>r.data[k]||''))
}
function gbpDisplay(r){
 if(!gbpConfig.configured||!gbpReport.checked)return r.data
 const {status}=gbpInfo(r)
 return {...r.data,gmb:status==='Not verified'?'Not Verified':status}
}
async function syncGBP(force=false){
 if(preview||!gbpConfig.enabled||!gbpConfig.configured||gbpBusy)return
 if(!force&&Date.now()/1000-(gbpReport.checked||0)<86400)return
 const generation=gbpGeneration
 const identities=new Map(rows.map(r=>[r.id,gbpIdentity(r)]))
 gbpBusy=true;gbpError='';render()
 try{
  const {report}=await accountRequest('gbpRead')
  if(generation===gbpGeneration)gbpReport={...report,identities}
 }catch(e){if(generation===gbpGeneration)gbpError=e.message}
 finally{
  if(generation===gbpGeneration){
   gbpBusy=false
   if([0,1,4,5].includes(page))render()
   if(drawer.open&&tab===3&&draft&&$('#gbpLive'))$('#gbpLive').outerHTML=gbpDetails(draft)
  }
 }
}
function gbpInfo(r){
 const record=gbpReport.identities&&gbpReport.identities.get(r.id)!==gbpIdentity(r)?null:gbpReport.results?.[r.id]
 const profile=record?.profile,voice=record?.verification
 const status=!record?(gbpConfig.configured?'Not checked':'Not connected'):!profile?record.status:
  voice?.hasVoiceOfMerchant?'Verified':voice?.verify?'Not verified':voice?.waitForVoiceOfMerchant?'Pending':voice?'Needs review':'Unknown'
 const address=profile?.storefrontAddress
 const values={gPhone:profile?.phoneNumbers?.primaryPhone||'',gWeb:profile?.websiteUri||'',
  gAddress:address?[...(address.addressLines||[]),address.locality,address.administrativeArea,address.postalCode,address.regionCode].filter(Boolean).join(', '):''}
 return {record,profile,status,values}
}
function gbpChange(d,info,[key,field,label,mask]){
 const expected=d['proposed_'+field]?.trim()||d[field]?.trim()||d[key]?.trim()
 const current=info.values[field]
 const pending=info.record?.pending?.split(',').some(s=>s===mask||s.startsWith(mask+'.')||s==='*')
 if(pending)return 'Pending on Google'
 if(!expected||!current||!info.record?.publicView)return 'Not comparable'
 const clean=v=>key==='phone'?normal(key,v).replace(/^1(?=\d{10}$)/,''):normal(key,v)
 return clean(expected)===clean(current)?'Matches':'Mismatch'
}
function gbpComparison(r){
 const info=gbpInfo(r)
 return '<div class="gbpCompare">'+gbpPairs.map(pair=>{
  const [key,field,label]=pair,state=gbpChange(r.data,info,pair)
  return '<section><b>'+label+'</b><p>Google · '+esc(info.values[field]||'Unavailable')+'</p><p>Saved · '+esc(r.data[key]||'—')+'</p><label>Proposed '+label.toLowerCase()+'<input data-proposal="'+field+'" value="'+esc(r.data['proposed_'+field])+'" '+(account?.me.role==='viewer'?'disabled':'')+'></label><span class="gbpBadge" data-result="'+field+'">'+state+'</span></section>'
 }).join('')+'</div>'
}
function gbpDetails(r){
 const info=gbpInfo(r),p=info.profile,rec=info.record
 let html='<h3>Google Business Profile</h3><p>'+esc(info.status)+' · Read only on Google</p>'
 if(p){
  const hours=(p.regularHours?.periods||[]).map(t=>{
   const clock=x=>[x?.hours||0,x?.minutes||0].map(n=>String(n).padStart(2,'0')).join(':')
   return esc(t.openDay)+' '+clock(t.openTime)+'–'+(t.closeDay!==t.openDay?esc(t.closeDay)+' ':'')+clock(t.closeTime)
  })
  const maps=p.metadata?.mapsUri
  html+='<h3>'+esc(p.title)+'</h3><p>'+esc(rec.location)+' · '+esc(p.openInfo?.status||'Status unavailable')+'</p>'+
   '<p>'+esc([p.categories?.primaryCategory,...(p.categories?.additionalCategories||[])].map(c=>c?.displayName).filter(Boolean).join(', '))+'</p>'+
   '<p>'+esc([p.phoneNumbers?.primaryPhone,...(p.phoneNumbers?.additionalPhones||[])].filter(Boolean).join(', '))+'</p>'+
   '<p>'+esc(rec.reviews?.averageRating??'—')+' ★ · '+esc(rec.reviews?rec.reviews.totalReviewCount??0:'—')+' reviews</p>'+
   (maps&&url(maps)?'<a href="'+esc(url(maps))+'" target="_blank" rel="noopener noreferrer">Open Google Maps ↗</a>':'')+
   '<details><summary>Regular hours</summary>'+(hours.join('<br>')||'Unavailable')+'</details>'+
   '<p>Pending edits · '+esc(rec.pending===null?'Unavailable':rec.pending||'None reported')+'</p>'+
   (rec.differences?'<p>Google updates · '+esc(rec.differences)+'</p>':'')+
   (!rec.publicView?'<p>Showing managed profile details. Public comparison is unavailable.</p>':'')
 }else html+='<p>Check account access and the website. For multiple locations, enter the exact Google location ID or Place ID in Listing ID, save and refresh.</p>'
 return '<section id="gbpLive">'+html+'<p>Proposals stay in this dashboard. Save changes to keep them. Submit edits separately on Google.</p><div id="gbpComparison">'+gbpComparison(r)+'</div></section>'
}
document.addEventListener('input',e=>{
 const field=e.target.dataset.proposal
 if(!field||!draft||tab!==3||account?.me.role==='viewer')return
 const pair=gbpPairs.find(p=>p[1]===field)
 if(!pair)return
 draft.data['proposed_'+field]=e.target.value
 drawer.querySelector('[data-result="'+field+'"]').textContent=gbpChange(draft.data,gbpInfo(draft),pair)
})
// Manual reviews are independent of the optional Google integration.
const auditContacts=[
 ['gPhone','Phone','phone'],['gWeb','Website','website'],['gAddress','Address','address'],['hours','Business hours','']
]
const auditList=[
 ['gName','Business name'],['maps','Google Maps URL'],['category','Primary category'],['secondary','Additional categories'],
 ['gDescription','Business description'],['gmb','Verification status'],['additional','Additional phone'],['whatsapp','WhatsApp'],
 ['booking','Appointment URL'],['areas','Service areas'],['holidayHours','Holiday hours'],
 ['logo','Business logo'],['cover','Cover photo'],['photos','Business photos'],['services','Services'],['social','Social links']
]
const auditExtras=[['gEmail','Business email','email'],['city','City'],['state','State or province'],['postal','Postal code'],['country','Country'],['listing','Listing ID']]
const auditAllFields=[...auditContacts,...auditList,...auditExtras]
const auditHidden=new Set(['maps','gmb','logo','cover','social','listing'])
const auditEditable=auditAllFields.filter(([k])=>!auditHidden.has(k))
const auditStates={correct:'Correct',missing:'Missing',update:'Update required',submitted:'Submitted',unchecked:'Unchecked',na:'Not applicable'}
const fieldStates={...auditStates,correct:'Live',update:'Pending'}
const auditFilters={all:'Total Profiles',correct:'Up to Date',missing:'Missing Details',update:'Update Required',submitted:'Submitted',profilePending:'Verification Pending',suspended:'Suspended',unverified:'Not Verified',pending:'Pending verification check',verified:'Verified',unknown:'Verification Unknown',active:'Active',closed:'Closed',duplicate:'Duplicate',unrecorded:'Unknown',unchecked:'Unchecked',due:'Review due',late:'Submitted 7+ days ago'}
function auditParse(raw){
 try{return JSON.parse(raw||'{}')||{}}catch{return {}}
}
function auditTarget(d,key,base){
 const proposal='proposed_'+key
 return d[proposal]||''
}
function promoteAuditValue(d,review,field){
 const [k,,base]=field
 const value=auditTarget(d,k,base).trim()
 if(!value)return false
 d[k]=value
 d['proposed_'+k]=''
 review[k]={state:'correct',since:today()}
 return true
}
function auditStatus(d,review,[k,label,base]){
 const saved=review[k]?.state
 if(saved==='na'||saved==='submitted')return saved
 const value=String(d[k]||'').trim()
 const target=auditTarget(d,k,base)
 if(target&&target!==value)return 'update'
 if(base!==undefined){
  if(!value)return 'missing'
  if(saved==='missing')return 'unchecked'
 }else if(!value&&auditList.slice(0,11).some(x=>x[0]===k))return saved==='update'?'update':'missing'
 return Object.hasOwn(auditStates,saved)?saved:'unchecked'
}
function auditSummary(d,review=auditParse(d.gAudit)){
 const states=auditAllFields.map(f=>auditStatus(d,review,f))
 const visibleStates=states.filter((_,i)=>!auditHidden.has(auditAllFields[i][0]))
 const active=visibleStates.filter(v=>v!=='na')
 const pct=active.length?Math.round(100*active.filter(v=>v==='correct').length/active.length):0
 const elapsed=v=>(Date.parse(today())-Date.parse(v))/86400000
 const due=!d.checkedDate||elapsed(d.checkedDate)>=30
 const late=auditEditable.map(([k])=>review[k]).some(v=>v?.state==='submitted'&&elapsed(v.since)>=7)
 return {states,visibleStates,pct,due,late,profile:d.profile||'Unknown',verification:d.gmb||'Unknown'}
}
function auditMatch(a,filter){
 if(filter==='all')return true
 if(filter==='correct')return a.pct===100
 const profiles={profilePending:'Verification Pending',suspended:'Suspended',active:'Active',closed:'Closed',duplicate:'Duplicate',unrecorded:'Unknown'}
 const checks={verified:'Verified',unverified:'Not Verified',pending:'Pending',unknown:'Unknown'}
 if(Object.hasOwn(profiles,filter))return a.profile===profiles[filter]
 if(Object.hasOwn(checks,filter))return a.verification===checks[filter]
 if(filter==='due'||filter==='late')return a[filter]
 return a.visibleStates.includes(filter)
}
function gbpValues(r,a=auditSummary(r.data)){return [...auditContacts.map(([k])=>String(r.data[k]||'')),a.pct,a.profile]}
function auditBadge(d){
 const name=d.name||'Business'
 const logo=name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()
 return '<span class="auMark auTone'+(name.charCodeAt(0)%5)+'">'+esc(logo||name.slice(0,2))+'</span>'
}
function auditMeter(pct){return '<div class="auMeter"><b>'+pct+'%</b><progress max="100" value="'+pct+'"></progress></div>'}
function auditDot(state){return '<i class="auDot '+state+'" role="img" aria-label="'+auditStates[state]+'"></i>'}
const auditIcons={
 all:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 correct:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
 missing:'M12 3L2 21h20L12 3zM12 9v5m0 3v.2',
 update:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4M13 21h8',
 submitted:'M22 2L2 10l9 3 3 9 8-20zM11 13L22 2',
 suspended:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 5l14 14',
 active:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M7 12l3 3 7-7',
 closed:'M3 5h18v14H3zM8 9l8 6m0-6l-8 6',
 profilePending:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 unrecorded:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12 12 14m0 3v.2',
 verified:'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 12l3 3 5-6',
 unverified:'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM9 9l6 6m0-6l-6 6',
 pending:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 unknown:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12 12 14m0 3v.2'
}
function auditColor(value){
 if(['Verified','Active','active','correct','verified'].includes(value))return 'green'
 if(['Suspended','Not Verified','Closed','closed','suspended','unverified','missing'].includes(value))return 'red'
 if(['Pending','Verification Pending','profilePending','Duplicate','pending','update'].includes(value))return 'amber'
 return ['all','submitted'].includes(value)?'blue':'neutral'
}
function auditCards(items,title,keys){
 return '<section class="auGroup"><h2>'+title+'</h2><div class="auCards">'+keys.map(k=>{
  const icon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+auditIcons[k]+'"/></svg>'
  return '<button type="button" data-a="gbpFilter:'+k+'" aria-pressed="'+(gbpFilter===k)+'" class="auCard au-'+auditColor(k)+(gbpFilter===k?' chosen':'')+'"><span>'+auditFilters[k]+'</span><b>'+items.filter(x=>auditMatch(x.a,k)).length+'</b>'+icon+'</button>'
 }).join('')+'</div></section>'
}
function renderGBP(){
 const items=rows.map(r=>{const a=auditSummary(r.data);return {r,a,v:gbpValues(r,a)}}).filter(({r,v,a})=>[r.data.name,r.data.website,r.data.city,...v,a.verification].join(' ').toLowerCase().includes(query))
 const cards=auditCards(items,'Profile overview',['all','correct','missing','update','submitted','unchecked'])+
  auditCards(items,'Business profile status',['active','suspended','profilePending','closed','unrecorded'])
 const list=items.filter(x=>auditMatch(x.a,gbpFilter))
 activeGrid=gridLayout(['Phone','Web','Address','Hours','Complete','Profile status'],list)
 const choice=tableSize(),size=choice==='all'?Math.max(1,list.length):choice,max=Math.max(1,Math.ceil(list.length/size))
 num=Math.min(num,max)
 const body=list.slice((num-1)*size,num*size).map(({r,a,v})=>[
  '<div class="auCompany">'+auditBadge(r.data)+'<div><b>'+esc(r.data.name)+'</b>'+(a.late?'<small>Follow-up due</small>':a.due?'<small>Review due</small>':'')+'</div></div>',
  ...v.slice(0,4).map((value,i)=>'<div class="auValue" title="'+esc(fieldStates[a.visibleStates[i]]+' - '+value)+'">'+auditDot(a.visibleStates[i])+'<span>'+esc(value.replace(/^https?:\/\/(www\.)?/i,'')||'—')+'</span></div>'),
  auditMeter(a.pct),'<span class="auPill au-'+auditColor(a.profile)+'">'+esc(a.profile)+'</span>',btn(account?.me.role==='viewer'?'View':'Manage','audit:'+r.id,'auAction au-'+auditCombinedColor(r.data))])
 $('#panel').innerHTML=cards+'<section class="auTable">'+
 '<div class="auTools"><input type="search" aria-label="Search profiles" placeholder="Search businesses..." value="'+esc($('#search').value)+'"><select aria-label="Filter profiles">'+
 Object.entries(auditFilters).map(([k,title])=>'<option value="'+k+'" '+(k===gbpFilter?'selected':'')+'>'+(k==='all'?'All profiles':title)+'</option>').join('')+'</select>'+btn('Reorder','gridOrder')+(account?.me.role==='viewer'?'':btn('Import Excel','import'))+btn('Export Excel','export','blue')+'</div>'+
 (body.length?gridTable(activeGrid,body):'<div class="empty">No matching profiles</div>')+
 '<div class="auLegend">'+Object.entries(fieldStates).map(([k,title])=>'<span>'+auditDot(k)+title+'</span>').join('')+'</div>'+
 tablePager(list.length,size,max,choice,'main',num,'businesses')+'</section>'
 $('.auTools select').onchange=e=>{gbpFilter=e.target.value;num=1;render()}
 $('.auTools input').oninput=e=>{
  const {value,selectionStart}=e.target
  $('#search').value=value;query=value.trim().toLowerCase();num=1;renderGBP()
  const input=$('.auTools input');input.focus();input.setSelectionRange(selectionStart,selectionStart)
 }
}
const auditValueFields=auditList.slice(0,11).filter(([k])=>k!=='maps')
function auditExport(list){
 return [['Company',...auditContacts.flatMap(([,title])=>[title,'Correct '+title,title+' status']),...auditList.map(x=>x[1]+' check'),'Completion','Last checked','Checked by','Maps URL',...auditValueFields.map(([,title])=>title),'Business ID','Revision','Profile status','Rating','Reviews'],
 ...list.map(({r,a})=>[r.data.name,...auditContacts.flatMap(([k,,base],i)=>[r.data[k]||'',auditTarget(r.data,k,base),auditStates[a.visibleStates[i]]]),
 ...a.states.slice(4,4+auditList.length).map(s=>auditStates[s]),a.pct+'%',r.data.checkedDate||'',r.data.gCheckedBy||'',r.data.maps||'',...auditValueFields.map(([k])=>r.data[k]||''),r.id,r.rev,r.data.profile||'',r.data.rating||'',r.data.reviews||''])]
}
function auditActivity(key,value){
 if(!value)return ''
 if(key==='gReviewStamp')return Number.isFinite(+value)?date(+value):''
 if(key!=='gAudit')return value
 const states=auditParse(value)
 return [...auditContacts,...auditList,...auditExtras].filter(([k])=>states[k]?.state).map(([k,title])=>title+' - '+auditStates[states[k].state]).join(', ')
}
function auditHistory(r){
 const fields=auditAllFields
 const entries=[]
 for(const [index,entriesSource] of r.log.entries()){
  const [key,old,value,time,actor]=entriesSource
  const stamp='<small>'+esc(date(time))+' · '+esc(activityAuthor(actor,time))+'</small>'
  function add(title,before,after){
   entries.push('<div class="auEvent"><b>'+esc(title)+'</b><div>'+esc(before||'—')+' → '+esc(after||'—')+'</div>'+stamp+'</div>')
  }
  if(key==='gAudit'){
   const a=auditParse(old),b=auditParse(value)
   for(const [k,label] of fields)if((a[k]?.state||'unchecked')!==(b[k]?.state||'unchecked'))add(label+' status',fieldStates[a[k]?.state]||'Unchecked',fieldStates[b[k]?.state])
  }else{
   const field=fields.find(([k])=>key===k||key==='proposed_'+k)
   if(key==='profile')add('Profile status',old,value)
   if(field&&old&&key===field[0]&&!auditHidden.has(key)&&account?.me.role!=='viewer'){
    add(field[1],old,value)
    entries.push('<button type="button" class="link" data-reuse="'+index+'">Use previous '+esc(field[1].toLowerCase())+' as update</button>')
   }else if(field)add((key.startsWith('proposed_')?'Updated ':'')+field[1],old,value)
   if(key==='gReviewStamp')entries.push('<div class="auEvent"><b>Profile checked</b>'+stamp+'</div>')
  }
 }
 return entries.join('')||'<p>No saved changes yet.</p>'
}
function auditStatusOptions(d){
 const states=['Active','Suspended','Verification Pending','Closed']
 if(d.profile==='Duplicate')states.push('Duplicate')
 return choices(states,d.profile,'Unknown')
}
function auditCombinedColor(d){return auditColor(d.profile)}
function openAudit(r){
 if(!r||$('#profileAudit'))return
 const record=structuredClone(r),d=record.data,review=auditParse(d.gAudit)
 const viewer=account?.me.role==='viewer'
 const dlg=document.createElement('dialog')
 dlg.id='profileAudit'
 dlg.setAttribute('aria-labelledby','auTitle')
 const fields=auditEditable
 const stateSelect=([k,title])=>'<select aria-label="'+title+' status" data-state="'+k+'">'+Object.entries(fieldStates).map(([s,label])=>'<option value="'+s+'">'+label+'</option>').join('')+'</select>'
 const input=(key,value,title)=>{
  const long=['gDescription','hours','holidayHours','areas','services','social','gAddress'].includes(key.replace(/^proposed_/,''))
  const attrs=' data-value="'+key+'" maxlength="1200"'
  return '<label>'+title+(long?'<textarea rows="2"'+attrs+'>'+esc(value)+'</textarea>':'<input'+attrs+' value="'+esc(value)+'">')+'</label>'
 }
 const copyIcon='<svg aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/></svg>'
 const renderField=field=>{
  const [k,title,base]=field,target=auditTarget(d,k,base)
  return '<section class="auField"><div class="auRow"><b>'+title+'</b><button class="link" type="button" data-confirm="'+k+'" hidden>Mark live</button>'+stateSelect(field)+'</div><div class="auPair">'+input(k,d[k],'Current on Google')+
   '<div class="auTarget">'+input('proposed_'+k,target,'Updated details')+'<button type="button" data-copy="'+k+'" aria-label="Copy updated '+title+'">'+
   copyIcon+'</button></div></div></section>'
 }
 const detailValue=k=>auditTarget(d,k)||d[k]||''
 const detailRow=([k,title],state)=>{
  const value=detailValue(k)
  const display=value?esc(value):'<span class="auEmpty">'+(state==='na'?'&mdash;':'Not entered')+'</span>'
  return '<section class="auDetail"><div><b>'+title+'</b><div class="auText">'+display+'</div></div>'+
   '<span class="auSelect '+state+'">'+fieldStates[state]+'</span>'+
   (value?'<button type="button" data-copy-detail="'+k+'" title="Copy '+title+'" aria-label="Copy '+title+'">'+copyIcon+'</button>':'')+'</section>'
 }
 const groups=[
  ['Contact',['gPhone','additional','whatsapp','gEmail','gWeb','booking']],
  ['Business information',['gName','category','secondary','gDescription','services','photos']],
  ['Location',['gAddress','city','state','postal','country','areas']],
  ['Hours',['hours','holidayHours']]
 ]
 const filters={all:'All',missing:'Missing',update:'Pending',submitted:'Submitted',correct:'Live',unchecked:'Unchecked',na:'N/A'}
 const pencil='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4"/></svg>'
 const byKey=new Map(fields.map(f=>[f[0],f]))
 const checklist='<div class="auSticky"><div class="auFilters">'+Object.entries(filters).map(([id,label])=>'<button type="button" data-filter="'+id+'">'+label+'</button>').join('')+'</div>'+
  '<div class="auLine auHead"><span>Field</span><span>Current data</span><span>Updated data</span><span>Status</span><span>Action</span></div></div>'+
  groups.map(([title,keys],i)=>'<div data-group="'+i+'"><h4>'+title+'</h4>'+keys.map(k=>{
   const field=byKey.get(k)
   return '<div data-item="'+k+'"><div class="auLine" data-line="'+k+'"></div>'+
    '<div hidden data-editor="'+k+'">'+renderField(field)+'<div class="auDone"><button type="button" data-undo>Cancel edit</button><button type="button" data-done>Done</button></div></div></div>'
  }).join('')+'</div>').join('')+'<p data-empty hidden>No fields match this status.</p>'
 let filter='all',editing='',before,dirty=false
 const initialReview=JSON.stringify(review)
 const lineCache=new Map()
 function edit(k){
  editing=k
  error.textContent=''
  if(k)before=[d[k],d['proposed_'+k],review[k]]
  refresh()
  if(k){
   find('[data-editor="'+k+'"]').scrollIntoView({block:'nearest'})
   control(d[k]?'proposed_'+k:k).focus()
  }
 }
 function drawChecklist(){
  let count=0
  all('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.filter===filter)))
  groups.forEach(([,keys],i)=>{
   let visible=false
   for(const k of keys){
    const field=byKey.get(k),title=field[1],state=auditStatus(d,review,field)
    const open=k===editing,show=open||filter==='all'||filter===state
    find('[data-item="'+k+'"]').hidden=!show
    find('[data-editor="'+k+'"]').hidden=!open
    if(!show)continue
    visible=true;count++
    const next=auditTarget(d,k),add=!next&&!d[k],action=(viewer?'View':add?'Add':'Edit')+' '+title
    const line=find('[data-line="'+k+'"]')
    const markup='<b>'+title+'</b><span class="auCell" data-label="Current">'+esc(d[k]||'')+(d[k]?'':'&mdash;')+'</span>'+
     '<span class="auCell" data-label="Updated">'+(next?'<span>'+esc(next)+'</span><button type="button" data-copy-row="'+k+'" aria-label="Copy updated '+title+'" title="Copy updated value">'+copyIcon+'</button>':'&mdash;')+'</span>'+
     '<span class="auSelect '+state+'">'+fieldStates[state]+'</span><button type="button" data-edit="'+k+'" aria-expanded="'+open+'" aria-label="'+action+'" title="'+action+'">'+(open?'&minus;':viewer?'&#8250;':add?'+':pencil)+'</button>'
    if(lineCache.get(k)!==markup){line.innerHTML=markup;lineCache.set(k,markup)}
   }
   find('[data-group="'+i+'"]').hidden=!visible
  })
  find('[data-empty]').hidden=count>0
 }
 function discard(){return !busy&&(!dirty||confirm('Discard unsaved profile changes?'))}
 function warn(e){if(dirty){e.preventDefault();e.returnValue=''}}

 dlg.innerHTML='<header class="auRow"><h2 id="auTitle">'+(viewer?'View':'Manage')+' Profile</h2><button type="button" aria-label="Close" data-close>&times;</button></header>'+
 '<div class="auIntro"><div class="auCompany">'+auditBadge(d)+'<div><h3>'+esc(d.name)+'</h3><a target="_blank" rel="noopener noreferrer">Open Google Maps ↗</a></div></div>'+
 '<div class="auStatuses"><label>Business Profile Status<select data-profile-status>'+auditStatusOptions(d)+'</select></label></div>'+
 '<div class="auRow">Profile completion <b id="auPercent"></b></div><progress max="100" aria-label="Profile completion"></progress></div>'+
 '<div class="auTabs">'+['Contact details','Checklist','History'].map((title,i)=>'<button type="button" data-tabindex="'+i+'">'+title+'</button>').join('')+'</div>'+
 '<div class="auScroll"><div data-pane class="auReadout"></div><div data-pane class="auChecklist">'+checklist+'</div><div data-pane>'+auditHistory(r)+'</div></div>'+
 '<div class="auFoot"><div><strong data-dirty hidden>Unsaved changes &middot; </strong>Last checked: '+esc(d.checkedDate||'Never')+esc(d.gCheckedBy?' by '+d.gCheckedBy:'')+'</div>'+
 '<div role="alert"></div><div class="auRow"><button type="button" data-close>'+(viewer?'Close':'Cancel')+'</button>'+
 (viewer?'':'<button type="button" data-save class="blue">Save changes</button>')+'</div></div>'
 document.body.append(dlg)
 const find=s=>dlg.querySelector(s),all=s=>dlg.querySelectorAll(s),error=find('[role=alert]')
 const control=k=>find('[data-value="'+k+'"]')
 window.addEventListener('beforeunload',warn)
 dlg.oncancel=e=>{if(!discard())e.preventDefault()}
 const showTab=n=>{
  dlg.classList.toggle('auWide',n===1)
  all('[data-pane]').forEach((el,i)=>el.hidden=i!==n)
  all('[data-tabindex]').forEach((el,i)=>el.setAttribute('aria-pressed',String(n===i)))
  find('.auScroll').scrollTop=0
 }
 function setState(k,state){
  review[k]={state,since:state===review[k]?.state?review[k].since:today()}
 }
 function refresh(){
  dirty=!viewer&&(initialReview!==JSON.stringify(review)||d.profile!==r.data.profile||fields.some(([k])=>d[k]!==r.data[k]||d['proposed_'+k]!==r.data['proposed_'+k]))
  find('[data-dirty]').hidden=!dirty
  drawChecklist()
  const color='au-'+auditCombinedColor(d)
  find('[data-profile-status]').className=color
  if(!viewer)find('[data-save]').className='auAction '+color
  const a=auditSummary(d,review)
  find('progress').value=a.pct
  find('#auPercent').textContent=a.pct+'%'
  find('a').href=(d.maps&&url(d.maps))||'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([d.gName||d.name,d.gAddress||d.address,d.city].filter(Boolean).join(' '))
  find('.auReadout').innerHTML=fields.map((field,i)=>detailRow(field,a.visibleStates[i])).join('')
  fields.forEach(([k,,base],i)=>{
   const select=find('[data-state="'+k+'"]')
   select.value=a.visibleStates[i];select.className='auSelect '+a.visibleStates[i]
   find('[data-copy="'+k+'"]').hidden=!auditTarget(d,k,base)
   find('[data-confirm="'+k+'"]').hidden=viewer||!auditTarget(d,k,base)||['correct','na'].includes(a.visibleStates[i])
  })
 }
 if(viewer)all('input,select,textarea').forEach(el=>el.disabled=true)
 dlg.oninput=e=>{
  const key=e.target.dataset.value
  if(!key||viewer)return
  error.textContent=''
  d[key]=e.target.value.trim()
  const k=key.replace(/^proposed_/,'')
  const field=fields.find(x=>x[0]===k)
  if(!field){refresh();return}
  setState(k,'unchecked')
  if(k!=='gmb'&&d['proposed_'+k])setState(k,'update')
  refresh()
 }
 dlg.onchange=e=>{
  if(!viewer&&e.target.hasAttribute('data-profile-status')){
   d.profile=e.target.value
   error.textContent=''
   refresh()
   return
  }
  const k=e.target.dataset.state
  if(!k||viewer)return
  const state=e.target.value,field=fields.find(x=>x[0]===k)
  error.textContent=''
  if(k!=='gmb'&&state==='correct'&&auditTarget(d,k,field[2])){markLive(field);return}
  if(state==='submitted'&&k!=='gmb'&&!auditTarget(d,k,field[2]))error.textContent='Enter updated details before marking them submitted.'
  else if(state==='missing'&&control(k)?.value.trim())error.textContent='Clear the current value before marking it missing.'
  else if(state==='correct'&&(control(k)||k==='gmb')&&!d[k])error.textContent='Enter the current value first.'
  else setState(k,state)
  refresh()
 }
 function markLive(field){
  const [k,title,base]=field,value=auditTarget(d,k,base)
  if(!value||!confirm('Is this '+title.toLowerCase()+' live on Google?\n'+value+'\nSave changes to replace the current value.')){refresh();return}
  promoteAuditValue(d,review,field)
  control(k).value=d[k];control('proposed_'+k).value=''
  error.textContent='';refresh()
 }
 dlg.onclick=async e=>{
  const button=e.target.closest('button')
  if(!button)return
  const data=button.dataset
  if('close' in data){if(discard())dlg.close();return}
  if(data.filter){filter=data.filter;edit('');find('.auScroll').scrollTop=0;return}
  if(data.copyRow)return copy(auditTarget(d,data.copyRow))
  if(data.edit){edit(editing===data.edit?'':data.edit);return}
  if('done' in data||'undo' in data){
   const k=editing
   if('undo' in data&&k&&!viewer){
    const target='proposed_'+k
    ;[d[k],d[target],review[k]]=before
    control(k).value=d[k]||'';control(target).value=d[target]||''
   }
   edit('');return
  }
  if('tabindex' in data){showTab(+data.tabindex);return}
  if(data.copyDetail)return copy(detailValue(data.copyDetail))
  if(data.copy){const value=auditTarget(d,data.copy,fields.find(x=>x[0]===data.copy)[2]);return value?copy(value):notify('No details to copy')}
  if(viewer||busy)return
  if(data.confirm){markLive(fields.find(x=>x[0]===data.confirm));return}
  if('reuse' in data){
   const [k,previous]=r.log[Number(data.reuse)]
   const target=control('proposed_'+k)
   if(target.value&&target.value!==previous&&!confirm('Replace the pending update with the previous value?'))return
   filter='all';showTab(1);edit(k)
   d['proposed_'+k]=target.value=previous
   setState(k,'update')
   refresh();target.focus();return
  }
  if(!('save' in data))return
  for(const key of ['booking','gWeb','proposed_gWeb','proposed_booking']){
   if(d[key]&&d[key]!==r.data[key]&&(!url(d[key])||/^(?!https?:)[a-z]+:/i.test(d[key]))){
    filter='all';showTab(1);edit(key.replace(/^proposed_/,''));error.textContent='Enter a valid URL for '+(key.endsWith('booking')?'appointments':'the website')+'.';control(key).focus();return
   }
  }
  const a=auditSummary(d,review)
  fields.forEach(([k],i)=>setState(k,a.visibleStates[i]))
  d.gAudit=JSON.stringify(review)
  d.checkedDate=today();d.gCheckedBy=account?.me.name||account?.me.email||'Preview'
  d.gReviewStamp=String(Date.now())
  busy=true;button.disabled=true;dlg.inert=true
  try{
   if(await api('save',[structuredClone(record)])){dirty=false;dlg.close();render();notify('Review saved in AceWebPro')}
   else error.textContent='Changes could not be saved.'
  }catch(err){error.textContent=err.message}
  finally{busy=false;button.disabled=false;dlg.inert=false}
 }
 dlg.onclose=()=>{window.removeEventListener('beforeunload',warn);if(dlg.contains(toast))document.body.append(toast);dlg.remove()}
 showTab(0);refresh();dlg.showModal()
}
