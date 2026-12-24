'use strict'
function leadDay(offset){
 const d=new Date()
 d.setDate(d.getDate()+offset)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
const leadFilter={from:leadDay(-29),to:leadDay(0),business:''}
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
 return '<section class="ldBox"><div class="ldHead"><h2>Enquiries by company</h2><span>'+data.total+' leads &middot; '+pairs.length+' companies</span></div>'+
 (pairs.length?'<div class="ldBars">'+pairs.map(([id,count])=>'<button type="button" data-business-filter="'+esc(id)+'"><span>'+esc(leadName(id))+'</span><i><em style="width:'+100*Number(count)/max+'%"></em></i><b>'+Number(count)+'</b></button>').join('')+'</div>':
 '<p>No enquiries in this period. Check the filters or connect a MetForm website.</p>')+'</section>'
}
function leadRow(r){
 const tel=(r.phone||'').replace(/[^0-9+]/g,'')
 const contact=(r.email?'<a href="mailto:'+encodeURIComponent(r.email)+'">'+esc(r.email)+'</a>':'')+
 (tel?'<a href="tel:'+tel+'">'+esc(r.phone)+'</a>':'')
 return '<tr><td><p>'+esc(leadName(r.business))+'</p></td><td>'+esc(r.name||'Name unavailable')+contact+'</td><td>'+
 esc(r.service||r.form)+'<small>'+esc(r.service?r.form:'')+'</small></td><td><details><summary>'+esc((r.message||'View source').slice(0,64))+(r.message.length>64?'...':'')+'</summary>'+
 '<div>'+esc(r.message)+'</div><small>'+esc(r.source)+'</small></details></td><td>'+esc(new Date(r.stamp*1000).toLocaleString())+'</td></tr>'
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
 $('#ldReset').onclick=()=>{Object.assign(leadFilter,{from:leadDay(-29),to:leadDay(0),business:''});reload()}
 $('#ldRefresh').onclick=()=>renderLeads()
 $('#ldSetup').disabled=true
 if(!(start>0&&end>start)){result.textContent='Choose a valid start and end date.';return}
 try{
  const size=Math.min(100,Number(tableSize())||10)
  const data=await accountRequest('leadList',{start,end,business:leadFilter.business,page:num,size})
  if(request!==leadRequest||page!==14||!result.isConnected)return
  num=data.page
  const max=Math.max(1,Math.ceil(data.total/size))
  result.innerHTML=leadChart(data)+'<section class="ldBox"><div class="ldHead"><h2>Lead inbox</h2><span>'+data.connected.length+' websites with keys</span></div>'+
   '<div class="ldScroll"><table><thead><tr><th>Company</th><th>Contact</th><th>Service / form</th><th>Message</th><th>Received</th></tr></thead><tbody>'+
   (data.items.map(leadRow).join('')||'<tr><td colspan="5">No matching leads</td></tr>')+'</tbody></table></div>'+
   tablePager(data.total,size,max,size,'main',num,'leads')+'</section>'
  result.querySelectorAll('[data-business-filter]').forEach(el=>el.onclick=()=>{leadFilter.business=el.dataset.businessFilter;reload()})
  $('#ldSetup').disabled=false
  $('#ldSetup').onclick=()=>leadSetup(data.connected)
 }catch(e){result.textContent=e.message}
}
function leadSetup(connected){
 const box=document.createElement('dialog')
 box.className='ldSetup'
 box.setAttribute('aria-label','Connect a MetForm website')
 box.innerHTML='<h2>Connect a MetForm website</h2><p>Install and activate the connector on the company website.</p>'+
 '<a href="acewebpro-metform.zip" download>Download WordPress plugin</a>'+
 '<label>Company<select>'+leadOptions(leadFilter.business)+'</select></label><p id="ldStatus"></p>'+
 '<div><button class="blue" id="ldCreate">Create key</button> <button id="ldRevoke">Revoke key</button></div>'+
 '<input aria-label="New company key" readonly hidden><p>Copy the new key now. In WordPress, open Settings &rarr; AceWebPro Leads. Enter the key and enquiry form IDs. Check the field names, save and submit a test enquiry.</p><button id="ldClose">Close</button>'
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
