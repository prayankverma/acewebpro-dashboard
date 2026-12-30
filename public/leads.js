'use strict'
function leadDay(offset){
 const d=new Date()
 d.setDate(d.getDate()+offset)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
const leadFilter={from:leadDay(-29),to:leadDay(0),business:'',form:'',term:'',folder:'inbox'}
let leadRequest=0
function leadRange(){
 const start=new Date(leadFilter.from+'T00:00:00'),end=new Date(leadFilter.to+'T00:00:00')
 end.setDate(end.getDate()+1)
 return {start:start.getTime()/1000,end:end.getTime()/1000}
}
function leadName(id){
 return rows.find(r=>r.id===id)?.data.name||'Former business'
}
function leadOptions(id){
 return rows.map(r=>'<option value="'+esc(r.id)+'" '+(id===r.id?'selected':'')+'>'+esc(r.data.name)+'</option>').join('')
}
function leadChart(data){
 const pairs=Object.entries(data.counts).sort((a,b)=>b[1]-a[1])
 const max=Number(pairs[0]?.[1])||1
 return '<section class="ldBox"><div class="ldHead"><h2>Enquiries by company</h2><span>'+data.total+' leads &middot; '+pairs.length+(pairs.length===1?' company':' companies')+'</span></div>'+
 (pairs.length?'<div class="ldBars">'+pairs.map(([id,count])=>'<button type="button" data-business-filter="'+esc(id)+'"><span>'+esc(leadName(id))+'</span><span class="ldTrack" aria-hidden="true" style="--fill:'+100*Number(count)/max+'%"></span><b>'+Number(count)+'</b></button>').join('')+'</div>':
 '<p>No enquiries in this period. Check the filters or open Settings → Integrations to connect a MetForm website.</p>')+'</section>'
}
function leadActions(r){
 const star=r.important?'Remove important mark':'Mark important'
 const view='<button data-entry>View entry</button>'
 if(leadFilter.folder==='trash')return '<div class="ldActions">'+view+'<button data-single="restore">Restore</button></div>'
 return '<div class="ldActions">'+(r.spam?'':'<button class="ldStar" data-mark="important" aria-pressed="'+r.important+'" title="'+star+'" aria-label="'+star+'">'+(r.important?'&#9733;':'&#9734;')+'</button>')+view+
 '<button data-mark="spam">'+(r.spam?'Restore':'Spam')+'</button></div>'
}
function leadValue(v){
  if(Array.isArray(v))return v.map(leadValue).join('\n')
  if(v&&typeof v==='object')return Object.entries(v).map(([k,x])=>k+': '+leadValue(x)).join('\n')
  return v==null?'':String(v)
 }
function leadAnswers(r){
 const extra=Object.entries(r.extra||{})
 const mapped=[['Full Name',r.name],['Email',r.email],['Phone',r.phone],['Service',r.service],['Message',r.message]]
 const company=extra.filter(([k])=>/^company( name)?$/i.test(k))
 const other=extra.filter(([k])=>!/^company( name)?$/i.test(k))
 const fields=r.form_answers&&extra.length
  ? [...extra,...mapped.filter(([k,v])=>v&&!extra.some(([label,x])=>(x===v&&(k!=='Full Name'||/^(?:(?:your|first|last|full|contact|customer|applicant|candidate|client)\s*)*name$|^contact person$/i.test(label)))||label.toLowerCase()===k.toLowerCase()||(k==='Full Name'&&/^(first|last) name$/i.test(label))))]
  : [mapped[0],...company,...mapped.slice(1,4),...other,mapped[4]]
 return fields.map(([label,v])=>[label,leadValue(v).trim()]).filter(([,v])=>v&&(r.form_answers||!/^(?:enter (?:your )?(?:(?:full |company )?name|(?:phone|mobile)(?: number)?|email(?: address)?)|tell us about roles, number of workers, location etc)$/i.test(v)))
}
function leadReply(r,details=false){
 const log=r.autoReply,state=log?.state||'No record'
 const reasons={
  Sent:'Accepted by the SMTP server. Inbox delivery is unconfirmed.',
  Failed:'Send failed. Check the SMTP settings and recent emails.',
  Sending:'Sending started. No final result recorded.',
  Disabled:'Automatic email was disabled for this business.',
  'No valid email':'No valid recipient email was captured.',
  'Sender address':'Recipient matches the sending mailbox.',
  'Saved import':'Imported entries do not trigger automatic email.',
  'Log unavailable':'Email history could not be loaded.',
  'No record':'No send record was found for this entry. The outcome is unknown.'
 }
 const label=log?.attempts!=null&&Number(log.attempts)===0?'Skipped':state
 const note=reasons[state]||state
 const stamp=log?.updated?date(Number(log.updated)*1000):''
 const info=details?note+(stamp?' '+stamp:'')+(Number(log?.attempts)>0?' · Attempts: '+log.attempts:''):label==='Skipped'?state:stamp
 return '<span class="ldReply" data-state="'+esc(label)+'" title="'+esc(note)+'">'+esc(label)+'</span>'+(info?'<small>'+esc(info)+'</small>':'')
}
function leadRow(r){
 const tel=(r.phone||'').replace(/[^0-9+]/g,'')
 const contact='<div class="ldContact"><span>Mobile:</span>'+(tel?'<a href="tel:'+tel+'">'+esc(r.phone)+'</a>':'<span>&mdash;</span>')+
 '<span>Email:</span>'+(r.email?'<a href="mailto:'+encodeURIComponent(r.email)+'">'+esc(r.email)+'</a>':'<span>&mdash;</span>')+'</div>'
 const time=new Date(r.stamp*1000)
 return '<tr><td><input type="checkbox" data-pick value="'+esc(r.id)+'" aria-label="Select '+esc(leadName(r.business)+' '+(r.name||r.form))+'"></td><td><p>'+esc(leadName(r.business))+'</p><small>'+esc(r.form)+'</small></td><td>'+
 (r.name?'<p>'+esc(r.name)+'</p>':'')+contact+'</td><td>'+
 esc(time.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))+'<small>'+esc(time.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}))+'</small></td>'+
 '<td>'+leadReply(r)+'</td><td>'+leadActions(r)+'</td></tr>'
}
function leadDetails(r){
 const box=document.createElement('dialog')
 box.className='ldSetup ldEntry'
 box.setAttribute('aria-labelledby','ldEntryTitle')
 const fields=leadAnswers(r)
 const answers=fields.map(([label,text])=>{
  return '<dt>'+esc(label)+'</dt><dd>'+esc(text)+'</dd>'
 }).join('')
 box.innerHTML='<div class="ldHead"><h2 id="ldEntryTitle">' +esc(r.form||'Form entry')+'</h2><button type="button">Close</button></div>'+
 '<div class="ldEntryBody" tabindex="0"><p class="ldOrigin">'+esc(leadName(r.business))+' &middot; '+esc(date(r.stamp*1000))+'</p><div class="ldReplyDetail">Thank-you email '+leadReply(r,true)+'</div>'+(answers?'<section><dl>'+answers+'</dl></section>':'<p>No answers were saved for this entry.</p>')+'</div>'
 document.body.append(box)
 box.querySelector('button').onclick=()=>box.close()
 box.onclose=()=>box.remove()
 box.showModal()
}
async function exportLeads(button,total){
 const filter={...leadFilter,...leadRange()}
 const company=filter.business?leadName(filter.business):'All companies'
 const filename=['Enquiries',company.replace(/[^a-z0-9 -]/gi,'_').slice(0,80),filter.folder,filter.from,filter.to].join('-')+'.xlsx'
 const items=[],seen=new Set(),caption=button.textContent
 button.disabled=true
 try{
  for(let n=1;items.length<total;n++){
   button.textContent='Exporting '+items.length+' / '+total
   const result=await accountRequest('leadList',{...filter,page:n,size:100})
   if(!button.isConnected)return
   if(result.total!==total||result.page!==n||!result.items.length)throw Error('Leads changed. Refresh and export again.')
   for(const r of result.items){
    if(seen.has(r.id)||(filter.business&&r.business!==filter.business))throw Error('Leads changed. Refresh and export again.')
    seen.add(r.id)
    items.push(r)
   }
  }
  items.sort((a,b)=>leadName(a.business).localeCompare(leadName(b.business))||b.stamp-a.stamp)
  const extras=[...new Set(items.flatMap(r=>Object.keys(r.extra||{})))]
  const headers=['Company','Name','Mobile','Email','Source plugin','Form','Service','Message','Received (UTC)','Source page','Important','Spam',...extras]
  const values=items.map(r=>[leadName(r.business),r.name,r.phone,r.email,r.plugin||'',r.form,r.service,r.message,
   new Date(r.stamp*1000).toISOString(),r.source,r.important?'Yes':'No',r.spam?'Yes':'No',...extras.map(k=>Object.prototype.hasOwnProperty.call(r.extra||{},k)?r.extra[k]:'')])
  await downloadWorkbook('Enquiries',filename,[headers,...values])
 }catch(e){notify(e.message)}
 finally{button.disabled=false;button.textContent=caption}
}
function leadToolbar(){
 return '<div class="ldHead"><div class="ldTabs">'+Object.entries({inbox:'Inbox',important:'Important',spam:'Spam',trash:'Trash'}).map(([key,label])=>'<button data-folder="'+key+'">'+label+' <b></b></button>').join('')+
 '</div><span id="ldUpdated" role="status"></span><form id="ldFind"><input type="search" aria-label="Search enquiries" placeholder="Search enquiries" maxlength="120" value="'+esc(leadFilter.term)+'"><button>Search</button></form></div>'+
 '<div id="ldBulk" class="ldActions" hidden><strong></strong><button data-do="clear">Clear selection</button><button data-do="important">☆ Mark important</button><button data-do="spam">Mark spam</button><button data-do="inbox">Move to inbox</button><button data-do="trash">Delete selected</button><button data-do="restore">Restore selected</button></div>'
}
async function renderLeads(){
 if(!isOwner())return
 const panel=$('#panel'),request=++leadRequest
 if(!panel.querySelector('.ldPage')){
  panel.innerHTML='<div class="ldPage"><div class="ldTop"><button id="ldRefresh">↻ Refresh</button><button id="ldExport" disabled>Export Excel</button></div>'+
   '<div class="ldControls"><label>Company<select id="ldBusiness"><option value="">All companies</option>'+leadOptions(leadFilter.business)+'</select></label>'+
   '<label>Form<select id="ldForm" disabled><option>All forms</option></select></label>'+
   '<label>From<input type="date" id="ldFrom"></label><label>Through<input type="date" id="ldTo"></label>'+
   '<label>Period<select id="ldPeriod"><option value="">Custom dates</option><option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label><button id="ldClear">Reset</button></div>'+
   '<div id="ldChart"></div><section class="ldBox">'+leadToolbar()+
   '<div class="ldScroll"><table><thead><tr><th><input type="checkbox" id="ldAll" aria-label="Select current page"></th><th>Company / Form</th><th>Contact</th><th>Received</th><th>Thank-you email</th><th>Actions</th></tr></thead><tbody></tbody></table></div><div id="ldPager"></div></section></div>'
 }
 const root=panel.querySelector('.ldPage'),find=q=>root.querySelector(q)
 const refresh=find('#ldRefresh'),status=find('#ldUpdated'),body=find('tbody'),bulk=find('#ldBulk'),all=find('#ldAll')
 const {start,end}=leadRange()
 function reload(){num=1;renderLeads()}
 for(const [selector,key] of [['#ldBusiness','business'],['#ldFrom','from'],['#ldTo','to']]){
  find(selector).value=leadFilter[key]
  find(selector).onchange=e=>{leadFilter[key]=e.target.value;leadFilter.form='';reload()}
 }
 const period=find('#ldPeriod')
 period.value=String([1,7,30,90].find(n=>leadFilter.to===leadDay(0)&&leadFilter.from===leadDay(1-n))||'')
 period.onchange=()=>{
  if(!period.value){find('#ldFrom').focus();return}
  Object.assign(leadFilter,{from:leadDay(1-Number(period.value)),to:leadDay(0),form:''})
  reload()
 }
 find('#ldClear').onclick=()=>{Object.assign(leadFilter,{business:'',form:'',term:'',folder:'inbox'});find('#ldFind input').value='';period.value='30';period.onchange()}
 refresh.onclick=()=>renderLeads()
 find('#ldFind').onsubmit=e=>{e.preventDefault();leadFilter.term=find('#ldFind input').value.trim();reload()}
 root.querySelectorAll('[data-folder]').forEach(el=>el.onclick=()=>{leadFilter.folder=el.dataset.folder;reload()})
 const size=Math.min(100,Number(tableSize())||10)
 const query={start,end,business:leadFilter.business,form:leadFilter.form,term:leadFilter.term,folder:leadFilter.folder,page:num,size}
 const alertSeq=leadBell.latest
 const scope=JSON.stringify(query)
 const current=()=>request===leadRequest&&page===14&&root.isConnected
 refresh.disabled=true
 refresh.textContent='↻ Refreshing…'
 status.textContent=body.children.length?'Updating…':'Loading enquiries…'
 root.setAttribute('aria-busy','true')
 try{
  if(!(start>0&&end>start))throw Error('Choose a valid date range.')
  const data=await accountRequest('leadList',query)
  if(!current())return
  const forms=(data.forms||[]).filter(x=>x.form_name)
  const select=find('#ldForm')
  const options='<option value="">All forms</option>'+forms.map((x,i)=>'<option value="'+i+'">'+esc((leadFilter.business?'':leadName(x.business)+' · ')+x.form_name)+'</option>').join('')
  if(select.dataset.options!==options){select.innerHTML=options;select.dataset.options=options}
  const active=forms.findIndex(x=>x.form_name===leadFilter.form&&x.business===leadFilter.business)
  select.value=active<0?'':String(active)
  select.disabled=!forms.length
  select.onchange=()=>{
   const item=select.value===''?null:forms[Number(select.value)]
   leadFilter.form=item?.form_name||''
   if(item)leadFilter.business=item.business
   reload()
  }
  num=data.page
  const write=(el,html)=>{if(el._lastHTML!==html){el.innerHTML=html;el._lastHTML=html}}
  write(find('#ldChart'),leadChart(data))
  root.querySelectorAll('[data-business-filter]').forEach(el=>el.onclick=()=>{leadFilter.business=el.dataset.businessFilter;leadFilter.form='';reload()})
  root.querySelectorAll('[data-folder]').forEach(el=>{
   el.setAttribute('aria-pressed',el.dataset.folder===query.folder)
   el.querySelector('b').textContent=data.tabs[el.dataset.folder]??0
  })
  const exportBtn=find('#ldExport')
  exportBtn.disabled=!data.total
  exportBtn.onclick=()=>exportLeads(exportBtn,data.total)
  const checked=()=>Array.from(body.querySelectorAll('[data-pick]:checked'),el=>el.value)
  const kept=new Set(root._scope===scope?checked():[])
  root._scope=JSON.stringify({...query,page:num})
  const trash=query.folder==='trash',spam=query.folder==='spam'
  const scroll=find('.ldScroll'),left=scroll.scrollLeft,top=scroll.scrollTop
  write(body,data.items.map(leadRow).join('')||'<tr><td colspan="6">No matching enquiries</td></tr>')
  scroll.scrollLeft=left;scroll.scrollTop=top
  if(!document.hidden&&query.folder==='inbox'&&!query.business&&!query.form&&!query.term&&data.page===1&&leadFilter.from<=leadDay(-7)&&leadFilter.to>=leadDay(0))acknowledgeLeadAlerts(alertSeq)
  write(find('#ldPager'),tablePager(data.total,size,Math.max(1,Math.ceil(data.total/size)),size,'main',num,'leads'))
  const boxes=[...body.querySelectorAll('[data-pick]')]
  function selection(){
   const n=checked().length
   all.disabled=!boxes.length
   all.checked=n>0&&n===boxes.length
   all.indeterminate=n>0&&n<boxes.length
   bulk.hidden=!n
   bulk.querySelector('strong').textContent=n+' selected'
   boxes.forEach(el=>el.closest('tr').classList.toggle('ldChosen',el.checked))
  }
  all.onchange=()=>{boxes.forEach(el=>el.checked=all.checked);selection()}
  async function change(op,params){
   if(root._saving||root._scope!==JSON.stringify({...query,page:data.page})||root.getAttribute('aria-busy')==='true'||!root.isConnected)return
   root._saving=true
   root.setAttribute('data-saving','true')
   try{
    await accountRequest(op,params)
    if(!root.isConnected||page!==14)return
    if(root._scope===scope&&op==='leadBulk'){boxes.forEach(el=>el.checked=false);selection()}
    await renderLeads()
   }catch(e){notify(e.message)}
   finally{root._saving=false;root.removeAttribute('data-saving')}
  }
  function apply(action,ids){
   if(action==='clear'){boxes.forEach(el=>el.checked=false);selection();return}
   if(action==='trash'&&!confirm('Move '+ids.length+' selected '+(ids.length===1?'enquiry':'enquiries')+' to Trash? You can restore them later.'))return
   if(ids.length)change('leadBulk',{action,ids})
  }
  bulk.querySelectorAll('[data-do]').forEach(el=>{
   const key=el.dataset.do
   el.hidden=key!=='clear'&&(trash?key!=='restore':key==='restore'||(spam?['important','spam'].includes(key):key==='inbox'))
   el.onclick=()=>apply(key,checked())
  })
  boxes.forEach((box,i)=>{
   const item=data.items[i],tr=box.closest('tr')
   box.checked=kept.has(item.id)
   box.onchange=selection
   tr.querySelector('[data-entry]').onclick=()=>leadDetails(item)
   tr.querySelectorAll('[data-mark]').forEach(button=>button.onclick=()=>{
    const field=button.dataset.mark
    change('leadMark',{id:item.id,field,value:!item[field]})
   })
   tr.querySelectorAll('[data-single]').forEach(el=>el.onclick=()=>apply(el.dataset.single,[item.id]))
  })
  selection()
  status.textContent='Updated '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})
 }catch(e){
  if(current()){
   status.textContent=body.children.length?'Update failed · Previous results shown':e.message
   notify(e.message)
   if(root._scope!==scope) find('#ldExport').disabled=true
  }
 }finally{
  if(current()){refresh.disabled=false;refresh.textContent='↻ Refresh';root.removeAttribute('aria-busy')}
 }
}
function leadSetup(connected){
 const box=document.createElement('dialog')
 box.className='ldSetup'
 box.setAttribute('aria-label','Connect a MetForm website')
 box.innerHTML='<h2>Connect a MetForm website</h2><p>Install and activate the connector on the company website.</p>'+
 '<a href="acewebpro-metform.zip?v=1100" download>Download WordPress plugin</a>'+
 '<div class="ldPicker"><span id="ldCompanyLabel">Company</span><button type="button" id="ldCompany" aria-expanded="false" aria-controls="ldChoices" aria-labelledby="ldCompanyLabel ldCompany"></button><div id="ldChoices" role="group" aria-labelledby="ldCompanyLabel" hidden></div></div><div class="ldLegend"><span class="ldDot active"></span>Key issued <span class="ldDot"></span>No key</div><p id="ldStatus" role="status"></p>'+
 '<div><button class="blue" id="ldCreate">Create key</button> <button id="ldRevoke">Revoke key</button></div>'+
 '<input aria-label="New company key" readonly hidden><p>Copy the new key now. In WordPress, open Settings &rarr; AceWebPro Leads. Enter the key. Choose all current and future forms or selected forms only. Exclude sensitive forms, save and submit a test enquiry. Enable Automatically capture all supported enquiry fields for the full entry. Use Custom mapping for any missing contact fields.</p><button id="ldClose">Close</button>'
 document.body.append(box)
 const select=box.querySelector('#ldCompany'),key=box.querySelector('input'),list=box.querySelector('#ldChoices')
 select.value=rows.find(r=>r.id===leadFilter.business)?.id||rows[0]?.id||''
 function label(id){
  const active=connected.includes(id)
  return '<span class="ldDot'+(active?' active':'')+'" role="img" aria-label="'+(active?'Key issued':'No key')+'"></span>'+esc(leadName(id))
 }
 function toggle(open){
  list.hidden=!open
  select.setAttribute('aria-expanded',String(open))
  if(open)list.querySelector('[aria-current=true]')?.focus()
 }
 select.onclick=()=>toggle(list.hidden)
 list.onclick=e=>{
  const choice=e.target.closest('button')
  if(!choice||select.disabled)return
  select.value=choice.value
  toggle(false);display();select.focus()
 }
 box.addEventListener('click',e=>{if(!e.target.closest('.ldPicker'))toggle(false)})
 box.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!list.hidden){e.preventDefault();toggle(false);select.focus();return}
  if(!e.target.closest('.ldPicker')||!['ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  if(list.hidden){toggle(true);return}
  const target=e.key==='ArrowUp'?e.target.previousElementSibling:e.target.nextElementSibling
  if(target?.matches('button'))target.focus()
 })
 function display(){
  select.innerHTML=select.value?label(select.value):'No companies'
  list.innerHTML=rows.map(r=>'<button type="button" value="'+esc(r.id)+'" aria-current="'+(r.id===select.value)+'">'+label(r.id)+'</button>').join('')
  const active=connected.includes(select.value)
  $('#ldStatus').textContent=active?'Key issued. Replacing it stops the previous connection.':'No key issued.'
  $('#ldCreate').textContent=active?'Replace key':'Create key'
  $('#ldCreate').disabled=!select.value
  $('#ldRevoke').hidden=!active
  key.hidden=true;key.value=''
 }
 async function change(revoke){
  const business=select.value
  if(connected.includes(business)&&!confirm('Disable the current key for '+leadName(business)+'?'))return
  select.disabled=$('#ldCreate').disabled=$('#ldRevoke').disabled=$('#ldClose').disabled=true
  try{
   const out=await accountRequest('leadKey',{business,revoke})
   connected=connected.filter(id=>id!==business)
   if(out.key)connected.push(business)
   display()
   if(out.key){key.hidden=false;key.value=out.key;key.select()}
  }catch(e){$('#ldStatus').textContent=e.message}
  finally{select.disabled=$('#ldCreate').disabled=$('#ldRevoke').disabled=$('#ldClose').disabled=false}
 }

 $('#ldCreate').onclick=()=>change(false)
 $('#ldRevoke').onclick=()=>change(true)
 $('#ldClose').onclick=()=>box.close()
 box.oncancel=e=>{if(select.disabled)e.preventDefault()}
 box.onclose=()=>{box.remove();if(page===14)renderLeads()}
 display();box.showModal()
}

const leadBell={key:'',seen:0,latest:0,count:0,pending:false,failed:false}
function paintLeadBell(){
 const button=$('#bell'),n=leadBell.count
 button.hidden=preview||!isOwner()
 if(button.hidden)return
 button.innerHTML=icon(5)+(n?'<b>'+n+'</b>':'')+(leadBell.failed?' !':'')
 button.title=leadBell.failed?'Unable to check enquiries. Open inbox':n?n+' new '+(n===1?'enquiry':'enquiries'):'Open enquiry inbox'
 button.setAttribute('aria-label',button.title)
}
function renderLeadBell(){
 paintLeadBell()
 if(preview||!isOwner())return
 const key='aceLeadSeen:'+account.me.email
 if(leadBell.key===key)return
 Object.assign(leadBell,{key,seen:0,latest:0,count:0,failed:false})
 paintLeadBell()
 checkLeadAlerts()
}
async function checkLeadAlerts(){
 if(preview||!isOwner()||document.hidden||leadBell.pending||!leadBell.key)return
 const {key}=leadBell
 leadBell.pending=true
 try{
  try{leadBell.seen=Math.max(leadBell.seen,Number(localStorage.getItem(key))||0)}catch{}
  const after=leadBell.seen
  const data=await accountRequest('leadAlerts',{after})
  if(!isOwner()||key!==leadBell.key||after!==leadBell.seen)return
  if(!Number.isInteger(data.count)||!Number.isInteger(data.latest))throw Error('Invalid notification response')
  const fresh=data.latest>Math.max(after,leadBell.latest)
  Object.assign(leadBell,{latest:data.latest,count:data.count,failed:false})
  if(fresh&&data.count){
   notify(data.count===1?'New enquiry from '+leadName(data.business):data.count+' new enquiries. Latest from '+leadName(data.business))
   if(page===14&&!$('#ldBulk:not([hidden])')&&!document.querySelector('dialog[open]'))renderLeads()
  }
 }catch{leadBell.failed=true}
 finally{leadBell.pending=false;paintLeadBell()}
}
function openLeadInbox(){
 if(!isOwner())return
 Object.assign(leadFilter,{from:leadDay(-29),to:leadDay(0),business:'',form:'',term:'',folder:'inbox'})
 const search=$('#ldFind input')
 if(search)search.value=''
 go(14)
}
function acknowledgeLeadAlerts(seq){
 if(seq<=leadBell.seen)return
 leadBell.seen=seq
 try{localStorage.setItem(leadBell.key,String(seq))}catch{}
 if(leadBell.latest<=seq)leadBell.count=0
 paintLeadBell()
}
if(!window.samples){
 setInterval(checkLeadAlerts,30000)
 document.addEventListener('visibilitychange',checkLeadAlerts)
}
