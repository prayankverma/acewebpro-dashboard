'use strict'
function leadDay(offset){
 const d=new Date()
 d.setDate(d.getDate()+offset)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
const leadFilter={from:leadDay(-29),to:leadDay(0),business:'',term:'',folder:'inbox'}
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
 (pairs.length?'<div class="ldBars">'+pairs.map(([id,count])=>'<button type="button" data-business-filter="'+esc(id)+'"><span>'+esc(leadName(id))+'</span><i><em style="width:'+100*Number(count)/max+'%"></em></i><b>'+Number(count)+'</b></button>').join('')+'</div>':
 '<p>No enquiries in this period. Check the filters or connect a MetForm website.</p>')+'</section>'
}
function leadActions(r){
 const star=r.important?'Remove important mark':'Mark important'
 return '<div class="ldActions">'+(r.spam?'':'<button class="ldStar" data-mark="important" aria-pressed="'+r.important+'" title="'+star+'" aria-label="'+star+'">'+(r.important?'&#9733;':'&#9734;')+'</button>')+
 '<button data-mark="spam">'+(r.spam?'Restore':'Spam')+'</button></div>'
}
function leadRow(r){
 const tel=(r.phone||'').replace(/[^0-9+]/g,'')
 const contact='<div class="ldContact"><span>Mobile:</span>'+(tel?'<a href="tel:'+tel+'">'+esc(r.phone)+'</a>':'<span>&mdash;</span>')+
 '<span>Email:</span>'+(r.email?'<a href="mailto:'+encodeURIComponent(r.email)+'">'+esc(r.email)+'</a>':'<span>&mdash;</span>')+'</div>'
 const time=new Date(r.stamp*1000)
 return '<tr><td><p>'+esc(leadName(r.business))+'</p><small>'+esc(r.form)+'</small></td><td>'+
 (r.name?'<p>'+esc(r.name)+'</p>':'')+contact+'</td><td>'+
 (r.service?'<p>'+esc(r.service)+'</p>':'')+'<div class="ldSnippet">'+esc(r.message||'No message')+'</div></td><td>'+
 esc(time.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))+'<small>'+esc(time.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}))+'</small></td>'+
 '<td><div class="ldActions"><button data-entry>View entry</button>'+leadActions(r)+'</div></td></tr>'
}
function leadDetails(r){
 const box=document.createElement('dialog')
 box.className='ldSetup ldEntry'
 box.setAttribute('aria-labelledby','ldEntryTitle')
 function value(v){
  if(Array.isArray(v))return v.map(value).join('\n')
  if(v&&typeof v==='object')return Object.entries(v).map(([k,x])=>k+': '+value(x)).join('\n')
  return v==null?'':String(v)
 }
 function section(title,fields){
  return '<section><h3>'+esc(title)+'</h3><dl>'+fields.map(([k,v])=>{
   const text=value(v)
   return '<dt>'+esc(k)+'</dt><dd>'+(text.trim()?esc(text):'<span class="ldMissing">Not captured</span>')+'</dd>'
  }).join('')+'</dl></section>'
 }
 const extra=Object.entries(r.extra||{})
 const mapped=[['Name',r.name],['Mobile',r.phone],['Email',r.email],['Service',r.service],['Message',r.message]]
 const remaining=mapped.filter(([,v])=>v&&!extra.some(([,answer])=>answer===v))
 box.innerHTML='<div class="ldHead"><h2 id="ldEntryTitle">Form entry</h2><button type="button">Close</button></div>'+
 '<div class="ldEntryBody" tabindex="0">'+
 section('Submission',[['Company',leadName(r.business)],['Form',r.form],['Source plugin',r.plugin],['Received',new Date(r.stamp*1000).toLocaleString()],['Source page',r.source]])+
 (r.form_answers&&extra.length?section('Form answers ('+extra.length+')',extra)+(remaining.length?section('Other mapped details',remaining):''):
 section('Contact',[['Name',r.name],['Mobile',r.phone],['Email',r.email]])+
 section('Enquiry',[['Service',r.service],['Message',r.message]])+
 (extra.length?section('Additional answers ('+extra.length+')',extra):'<p class="ldMissing">No additional answers were saved for this entry. Check Additional fields in WordPress for future submissions.</p>'))+
 '</div>'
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
function leadToolbar(data){
 return '<div class="ldHead"><div class="ldActions">'+Object.entries({inbox:'Inbox',important:'Important',spam:'Spam'}).map(([key,label])=>'<button data-folder="'+key+'" aria-pressed="'+(leadFilter.folder===key)+'">'+label+' ('+data.tabs[key]+')</button>').join('')+
 '</div><form id="ldFind"><input type="search" aria-label="Search enquiries" placeholder="Search enquiries" maxlength="120" value="'+esc(leadFilter.term)+'"><button>Search</button></form><button id="ldExport" class="blue" '+(data.total?'':'disabled')+'>Export Excel ('+data.total+')</button></div>'
}
async function renderLeads(){
 if(!isOwner())return
 const request=++leadRequest, panel=$('#panel')
 const {start,end}=leadRange()
 panel.innerHTML='<div class="ldPage"><div class="ldControls"><label>Company<select id="ldBusiness"><option value="">All companies</option>'+leadOptions(leadFilter.business)+'</select></label>'+
 '<label>From<input type="date" id="ldFrom" value="'+esc(leadFilter.from)+'"></label><label>Through<input type="date" id="ldTo" value="'+esc(leadFilter.to)+'"></label>'+
 '<button id="ldReset">Last 30 days</button><button id="ldRefresh">Refresh</button><button class="blue" id="ldSetup">Connect website</button></div>'+
 '<div id="ldResult" aria-live="polite">Loading enquiries...</div></div>'
 const result=$('#ldResult')
 function reload(){num=1;renderLeads()}
 for(const [selector,key] of [['#ldBusiness','business'],['#ldFrom','from'],['#ldTo','to']]){
  $(selector).onchange=e=>{leadFilter[key]=e.target.value;reload()}
 }
 $('#ldReset').onclick=()=>{Object.assign(leadFilter,{from:leadDay(-29),to:leadDay(0),business:'',term:'',folder:'inbox'});reload()}
 $('#ldRefresh').onclick=()=>renderLeads()
 $('#ldSetup').disabled=true
 if(!(start>0&&end>start)){result.textContent='Choose a valid start and end date.';return}
 try{
  const size=Math.min(100,Number(tableSize())||10)
  const data=await accountRequest('leadList',{start,end,business:leadFilter.business,term:leadFilter.term,folder:leadFilter.folder,page:num,size})
  if(request!==leadRequest||page!==14||!result.isConnected)return
  num=data.page
  const max=Math.max(1,Math.ceil(data.total/size))
  result.innerHTML=leadChart(data)+'<section class="ldBox">'+leadToolbar(data)+
   '<div class="ldScroll"><table><thead><tr><th>Company</th><th>Contact</th><th>Enquiry</th><th>Received</th><th>Actions</th></tr></thead><tbody>'+
   (data.items.map(leadRow).join('')||'<tr><td colspan="5">No matching leads</td></tr>')+'</tbody></table></div>'+
   tablePager(data.total,size,max,size,'main',num,'leads')+'</section>'
  result.querySelectorAll('[data-business-filter]').forEach(el=>el.onclick=()=>{leadFilter.business=el.dataset.businessFilter;reload()})
  result.querySelectorAll('[data-folder]').forEach(el=>el.onclick=()=>{leadFilter.folder=el.dataset.folder;reload()})
  $('#ldExport').onclick=e=>exportLeads(e.currentTarget,data.total)
  $('#ldFind').onsubmit=e=>{e.preventDefault();leadFilter.term=e.target.querySelector('input').value.trim();reload()}
  result.querySelectorAll('tbody tr').forEach((tr,i)=>{
   const item=data.items[i]
   if(!item)return
   tr.querySelector('[data-entry]').onclick=()=>leadDetails(item)
   tr.querySelectorAll('[data-mark]').forEach(button=>button.onclick=async()=>{
    const field=button.dataset.mark
    button.disabled=true
    try{
     await accountRequest('leadMark',{id:item.id,field,value:!item[field]})
     if(page===14)renderLeads()
    }catch(e){notify(e.message);button.disabled=false}
   })
  })
  $('#ldSetup').disabled=false
  $('#ldSetup').onclick=()=>leadSetup(data.connected)
 }catch(e){result.textContent=e.message}
}
function leadSetup(connected){
 const box=document.createElement('dialog')
 box.className='ldSetup'
 box.setAttribute('aria-label','Connect a MetForm website')
 box.innerHTML='<h2>Connect a MetForm website</h2><p>Install and activate the connector on the company website.</p>'+
 '<a href="acewebpro-metform.zip?v=160" download>Download WordPress plugin</a>'+
 '<label>Company<select>'+leadOptions(leadFilter.business)+'</select></label><p id="ldStatus"></p>'+
 '<div><button class="blue" id="ldCreate">Create key</button> <button id="ldRevoke">Revoke key</button></div>'+
 '<input aria-label="New company key" readonly hidden><p>Copy the new key now. In WordPress, open Settings &rarr; AceWebPro Leads. Enter the key. Choose all current and future forms or selected forms only. Exclude sensitive forms, save and submit a test enquiry. Enable Automatically capture all supported enquiry fields for the full entry. Use Custom mapping for any missing contact fields.</p><button id="ldClose">Close</button>'
 document.body.append(box)
 const select=box.querySelector('select'),key=box.querySelector('input')
 function display(){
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
 select.onchange=display
 $('#ldCreate').onclick=()=>change(false)
 $('#ldRevoke').onclick=()=>change(true)
 $('#ldClose').onclick=()=>box.close()
 box.oncancel=e=>{if(select.disabled)e.preventDefault()}
 box.onclose=()=>{box.remove();if(page===14)renderLeads()}
 display();box.showModal()
}
