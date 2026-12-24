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
 const expected=d['proposed_'+field]?.trim()||d[key]?.trim()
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
function gbpValues(r){
 const {profile,record,status,values}=gbpInfo(r)
 if(!gbpConfig.configured)return [r.data.gPhone,r.data.gWeb,r.data.gAddress||r.data.city,r.data.gmb,r.data.rating,r.data.reviews,'Saved record']
 const changes=gbpPairs.map(pair=>[pair[2],gbpChange(r.data,gbpInfo(r),pair)])
 const mismatch=changes.filter(x=>x[1]==='Mismatch').map(x=>x[0])
 const change=record?.pending?'Pending edits':mismatch.length?'Check '+mismatch.join(', '):changes.some(x=>x[1]==='Matches')?'Matches available fields':'—'
 return [values.gPhone,values.gWeb,values.gAddress,status,record?.reviews?.averageRating,record?.reviews?record.reviews.totalReviewCount??0:null,profile?change:'—']
}
function renderGBP(){
 const owner=isOwner()&&!preview,connected=gbpConfig.configured
 const toggle=owner?btn(gbpConfig.enabled?'Turn off automatic tracking':'Enable automatic tracking','gbpTracking'):''
 const actions=toggle+(owner&&gbpConfig.enabled&&gbpConfig.oauthReady?btn(connected?'Reconnect Google':'Connect Google Business Profile','gbpConnect','blue'):'')
 const toolbar='<div class="scTitle"><h2>Business Profile coverage</h2><div>'+actions+(connected?(gbpBusy?' Checking…':btn('Sync now','gbpSync')):'')+'</div></div>'
 const note=!gbpConfig.enabled?'Automatic tracking is off. Showing manually saved business details.':connected?(gbpReport.checked?'Last check · '+date(gbpReport.checked*1000):'Waiting for Google data'):'Showing saved details. Google Business Profile API approval and owner authorization are required for live data.'
 const items=rows.map(r=>({r,v:gbpValues(r)})).filter(({r,v})=>[r.data.name,r.data.website,...v].join(' ').toLowerCase().includes(query))
 const groups={all:()=>true,verified:x=>x.v[3]==='Verified',missing:x=>x.v[3]==='Not verified'||x.v[3]==='Not Verified',unknown:x=>!groups.verified(x)&&!groups.missing(x),changes:x=>/^(Pending|Check)/.test(x.v[6])}
 const cards=[['all','Businesses'],['verified','Verified'],['missing','Not verified'],['unknown','Needs review'],['changes','Edits or mismatches']].map(([key,title])=>btn('<span><b>'+items.filter(groups[key]).length+'</b>'+title+'</span>','gbpFilter:'+key,'scCount '+key+(gbpFilter===key?' chosen':''))).join('')
 const list=items.filter(groups[gbpFilter])
 activeGrid=gridLayout(['Phone','Website','Address','Verification','Rating','Reviews','Changes'],list)
 const choice=tableSize(),size=choice==='all'?Math.max(1,list.length):choice,max=Math.max(1,Math.ceil(list.length/size))
 num=Math.min(max,num)
 const body=list.slice((num-1)*size,num*size).map(({r,v})=>[
  '<span title="'+esc(r.data.name)+'" aria-label="'+esc(r.data.name)+'">'+businessLogo(r)+'</span>',
  esc(v[0]||'—'),link(v[1]),'<div class="gbpAddress">'+esc(v[2]||'—')+'</div>',esc(v[3]||'—'),esc(v[4]||'—'),esc(v[5]??'—'),esc(v[6]),btn('View','view:'+r.id+':3','link')])
 $('#panel').innerHTML='<div class="scDash gbpDash">'+toolbar+'<p>'+esc(note)+'</p>'+
 (gbpReport.partial?'<p>Some accounts could not be read. Check Business Information API access.</p>':'')+
 (gbpError?'<p role="alert">'+esc(gbpError)+'</p>':'')+'<div class="gbpCounts">'+cards+'</div></div>'+
 '<div class="tools"><h2>Business profiles ('+list.length+')</h2>'+btn('Reorder','gridOrder')+btn('Export saved records','export')+'</div>'+
 (body.length?gridTable(activeGrid,body):'<div class="empty">No matching businesses</div>')+tablePager(list.length,size,max,choice,'main',num,'businesses')
}
