'use strict'
function socialIcon(n){
 const paths={
  Facebook:'M14 22v-9h3l.5-3H14V8c0-1 .4-2 2-2h2V2h-3c-3 0-5 2-5 5v3H7v3h3v9z',
  YouTube:'M2 7Q2 4 6 4h12q4 0 4 3v10q0 3-4 3H6q-4 0-4-3Z M10 8v8l6-4Z',
  X:'M2 2h6l5 7 6-7h3l-8 9 8 11h-6l-6-8-7 8H1l8-10Z M6 4l11 16h1L7 4Z',
  TikTok:'M14 2h4q0 4 5 5v4q-3 0-5-2v7a7 7 0 1 1-8-7v4a3 3 0 1 0 4 3Z'
 }
 if(n==='LinkedIn')return 'in'
 const shape=n==='Instagram'?'<g fill="none" stroke="currentColor" stroke-width="2.3"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".5"/></g>':'<path fill="currentColor" fill-rule="evenodd" d="'+paths[n]+'"/>'
 return '<svg width="19" height="19" viewBox="0 0 24 24">'+shape+'</svg>'
}
const socialHosts={
 Facebook:['facebook.com','fb.com','fb.me'],Instagram:['instagram.com'],
 LinkedIn:['linkedin.com'],YouTube:['youtube.com','youtu.be'],
 X:['x.com','twitter.com'],TikTok:['tiktok.com']
}
function socialURL(value){
 const raw=(value||'').trim()
 if(!raw||/\s|\\/.test(raw)||/^(?!https?:)[a-z]+:/i.test(raw))return ''
 return url(raw)
}
function socialHandle(d,n,href){
 const u=new URL(href),parts=u.pathname.split('/').filter(Boolean)
 const slug=u.searchParams.get('id')||parts.at(-1)||u.hostname
 let handle=d[n+'_user']||slug
 try{handle=decodeURIComponent(handle)}catch{}
 return '@'+handle.replace(/^@+/,'')
}
function socialMissing(d,n){
 return d[n+'_status']!=='N/A'&&!socialURL(d[n+'_url'])
}
function socialCell(r,n){
 const d=r.data,href=socialURL(d[n+'_url']),state=d[n+'_status'],viewer=account?.me.role==='viewer'
 const label=esc(n+' for '+d.name),action='socialEdit:'+esc(r.id)+':'+n
 const status='<span class="smState" data-tone="'+tone(state)+'">'+esc(state||'Not recorded')+(viewer?'':' &#8964;')+'</span>'
 const edit=content=>viewer?content:'<button class="smEdit" aria-label="Edit '+label+'" data-a="'+action+'">'+content+'</button>'
 if(!href)return (viewer?'<span>—</span>':edit('+ Add link'))+(state?edit(status):'')
 return '<div class="smLink"><a target="_blank" rel="noopener noreferrer" href="'+esc(href)+'" title="'+esc(href)+'">'+esc(socialHandle(d,n,href))+'</a>'+
 '<button aria-label="Copy '+label+'" title="Copy profile link" data-a="socialCopy:'+esc(r.id)+':'+n+'"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H3V3h13v2"/></svg></button></div>'+edit(status)
}
function socialSizeKey(){
 return 'aceSocialRows:'+(account?.me?.email||'preview')
}
function socialSize(){
 try{
  const value=localStorage.getItem(socialSizeKey())
  if(value==='all')return value
  if(Number.isInteger(+value)&&+value>=1&&+value<=500)return +value
 }catch{}
 return 6
}
function socialPager(total,size,max,choice){
 const presets=[5,6,10,20,25,50,100]
 const custom=choice!=='all'&&!presets.includes(choice)
 const options=[...presets,'all','custom'].map(v=>'<option value="'+v+'" '+(v===(custom?'custom':choice)?'selected':'')+'>'+(v==='all'?'All':v==='custom'?'Custom':v)+'</option>').join('')
 const control=(target,label,text)=>'<button type="button" aria-label="'+label+'" data-a="bizPage:'+target+'" '+(target<1||target>max?'disabled':'')+'>'+text+'</button>'
 const start=Math.max(1,Math.min(num-2,max-4))
 let numbers=''
 for(let i=start;i<=Math.min(max,start+4);i++)numbers+='<button type="button" data-a="bizPage:'+i+'" aria-label="Page '+i+'" '+(i===num?'aria-current="page"':'')+'>'+i+'</button>'
 return '<div class="bottom smPages" role="navigation" aria-label="Social media pagination">'+
 '<span aria-live="polite">Showing '+(total?(num-1)*size+1:0)+'–'+Math.min(num*size,total)+' of '+total+' businesses</span>'+
 '<label>Rows per page <select id="smSize">'+options+'</select></label>'+
 '<form id="smCustom" '+(custom?'':'hidden')+'><input type="number" aria-label="Custom rows per page" min="1" max="500" required value="'+size+'"><button>Apply</button></form>'+
 '<div class="smNumbers">'+control(num===1?0:1,'First page','«')+control(num-1,'Previous page','‹')+numbers+control(num+1,'Next page','›')+control(num===max?max+1:max,'Last page','»')+'</div>'+
 '<form id="smJump"><label>Page <input type="number" min="1" max="'+max+'" required value="'+num+'"> of '+max+'</label><button>Go</button></form></div>'
}
function bindSocialPager(){
 const custom=$('#smCustom')
 function resize(value){
  try{localStorage.setItem(socialSizeKey(),String(value))}catch{notify('Page size could not be saved in this browser.')}
  num=1
  renderSocial(value)
 }
 $('#smSize').onchange=e=>{
  const value=e.target.value
  if(value==='custom'){custom.hidden=false;custom.querySelector('input').select();return}
  resize(value==='all'?value:Number(value))
 }
 custom.onsubmit=e=>{e.preventDefault();resize(custom.querySelector('input').valueAsNumber)}
 $('#smJump').onsubmit=e=>{
  e.preventDefault()
  num=e.currentTarget.querySelector('input').valueAsNumber
  render()
 }
}
function renderSocial(choice=socialSize()){
 const selected=filters.network?[filters.network]:nets
 const matches=(d,n)=>(!filters.state||d[n+'_status']===filters.state)&&(!filters.missing||socialMissing(d,n))
 const list=rows.filter(({data:d})=>[d.name,d.website,d.url,...selected.flatMap(n=>[d[n+'_url'],d[n+'_user']])].join(' ').toLowerCase().includes(query)&&
 selected.some(n=>matches(d,n))).map(r=>({r}))
 activeGrid=gridLayout(nets,list)
 const order=activeGrid.columns.map(i=>nets[i-1]).filter(n=>selected.includes(n))
 const size=choice==='all'?Math.max(1,list.length):choice
 const max=Math.max(1,Math.ceil(list.length/size))
 num=Math.min(num,max)
 const totals=[0,0,0,0]
 for(const {r} of list)for(const n of selected){
  if(!matches(r.data,n))continue
  const state=r.data[n+'_status']
  totals[0]++
  if(state==='Active')totals[1]++
  if(state==='Pending')totals[2]++
  if(socialMissing(r.data,n))totals[3]++
 }
 $('#subtitle').textContent=rows.length+' businesses'
 $('#cards').innerHTML=['Total profiles','Active','Pending','Missing links'].map((text,i)=>
 '<div class="smMetric" title="'+['Business and platform combinations','Recorded active statuses','Recorded pending statuses','No usable link, excluding N/A'][i]+'">'+icon([3,8,9,7][i])+'<div>'+text+'<b>'+totals[i]+'</b></div></div>').join('')
 const controls='<div class="smTools"><select aria-label="Platform" data-social="network">'+choices(nets,filters.network,'All platforms')+'</select>'+
 '<select aria-label="Account status" data-social="state">'+choices(options.Facebook_status,filters.state,'All statuses')+'</select>'+
 '<label><input type="checkbox" data-social="missing" '+(filters.missing?'checked':'')+'> Missing links only</label>'+
 (query||Object.values(filters).some(Boolean)?btn('Clear filters','socialReset','link'):'')+'<span></span>'+btn('Reorder','gridOrder')+btn('Import','import')+btn('Export Excel','export')+'</div>'
 const header=['Company',...order].map(name=>{
  const i=activeGrid.headers.indexOf(name),sorted=activeGrid.index===i
  const mark=i?'<i aria-hidden="true" class="smIcon sm'+i+'">'+socialIcon(name)+'</i>':''
  return '<th scope="col" aria-sort="'+(sorted?(activeGrid.sort.dir===1?'ascending':'descending'):'none')+'">'+btn(mark+name+'<span>'+(sorted?(activeGrid.sort.dir===1?'↑':'↓'):'↕')+'</span>','gridSort:'+i,'gridSort')+'</th>'
 }).join('')
 const body=list.slice((num-1)*size,num*size).map(({r})=>'<tr><td><button class="smCompany" title="'+esc(r.data.name)+'" aria-label="View '+esc(r.data.name)+' profiles" data-a="view:'+esc(r.id)+':2">'+businessLogo(r)+'</button></td>'+
 order.map(n=>'<td>'+socialCell(r,n)+'</td>').join('')+'</tr>').join('')
 const tableHTML='<div class="scroll gridScroll smGrid"><table><thead><tr>'+header+'</tr></thead><tbody>'+body+'</tbody></table></div>'
 $('#panel').innerHTML=controls+(body?tableHTML:'<div class="empty">No matching businesses</div>')+socialPager(list.length,size,max,choice)
 bindSocialPager()
}
function editSocial(r,n){
 if(!r||!nets.includes(n)||account?.me.role==='viewer')return
 const dlg=document.createElement('dialog'),d=r.data,raw=d[n+'_url']||''
 dlg.id='socialEditor'
 dlg.setAttribute('aria-labelledby','smTitle')
 dlg.innerHTML='<form><h2 id="smTitle">'+(raw?'Edit ':'Add ')+n+' link</h2><p>'+esc(d.name)+'</p>'+
 '<label>Profile URL<input autofocus type="text" inputmode="url" name="profile" placeholder="https://www.'+socialHosts[n][0]+'/…" value="'+esc(raw)+'"></label>'+
 '<label>Username (optional)<input name="handle" value="'+esc(d[n+'_user'])+'" placeholder="Use profile URL"></label>'+
 '<label>Status<select name="state">'+choices(options[n+'_status'],d[n+'_status'],'Not recorded')+'</select></label>'+
 '<p role="alert"></p><div class="row">'+(raw?'<button type="button" class="red" id="smRemove">Remove link</button>':'')+'<span></span><button type="button" id="smCancel">Cancel</button><button class="blue">Save</button></div></form>'
 document.body.append(dlg)
 const form=dlg.querySelector('form'),fields=form.elements
 dlg.onclose=()=>{if(dlg.contains(toast))document.body.append(toast);dlg.remove()}
 dlg.querySelector('#smCancel').onclick=()=>dlg.close()
 if(raw)dlg.querySelector('#smRemove').onclick=()=>{fields.profile.value='';fields.handle.value='';fields.state.value='Missing';fields.profile.focus()}
 form.onsubmit=async event=>{
  event.preventDefault()
  if(busy)return
  const value=fields.profile.value.trim(),href=socialURL(value),state=fields.state.value
  const error=msg=>dlg.querySelector('[role=alert]').textContent=msg
  if(value){
   const host=href&&new URL(href).hostname
   if(!host||!socialHosts[n].some(domain=>host===domain||host.endsWith('.'+domain)))return error('Enter a valid '+n+' profile URL.')
   if(state==='Missing'||state==='N/A')return error('Choose a status that matches the saved link.')
  }
  const next=structuredClone(r)
  next.data[n+'_url']=href
  next.data[n+'_user']=fields.handle.value.trim()
  next.data[n+'_status']=state
  next.data[n+'_Date']=today()
  if(await save([next])){document.body.append(toast);dlg.close()}
 }
 dlg.showModal()
}
