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
function socialURL(value,n){
 const raw=(value||'').trim()
 if(!raw||/\s|\\/.test(raw))return ''
 const href=url(raw)
 if(!href)return ''
 const u=new URL(href),host=u.hostname.replace(/^(www|m|mobile)\./,'')
 if(!socialHosts[n]?.includes(host)||host==='youtu.be'||u.port)return ''
 const path=u.pathname.replace(/\/+$/,'')
 const rules={
  Facebook:/^\/(?!share$|watch$|reels?$|groups$|events$|stories$|login$|photo$|photo.php$|posts$|marketplace$)(?:[\w.-]+|people\/[^/]+\/\d+)$/i,
  Instagram:/^\/(?!p$|reels?$|stories$|explore$|accounts$)[\w.]+$/i,
  LinkedIn:/^\/(company|in|school|showcase)\/[^/]+$/i,
  YouTube:/^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)$/i,
  X:/^\/(?!home$|search$|explore$|intent$|share$|i$)\w{1,15}$/i,
  TikTok:/^\/@[\w.]+$/
 }
 if(!rules[n].test(path))return ''
 let suffix=''
 if(n==='Facebook'&&path.toLowerCase()==='/profile.php'){
  const id=u.searchParams.get('id')
  if(!/^\d+$/.test(id))return ''
  suffix='?id='+id
 }
 return 'https://'+(host==='twitter.com'?'x.com':host)+path+suffix
}
function socialMissing(d,n){
 return d[n+'_status']!=='N/A'&&!socialURL(d[n+'_url'],n)
}
const smCopyIcon='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H3V3h13v2"/></svg>'
function socialCell(r,n){
 const raw=r.data[n+'_url'],href=socialURL(raw,n)
 const label=esc(n+' for '+r.data.name)
 if(!href)return account?.me.role==='viewer'?'&mdash;':'<button class="smEdit" data-a="socialEdit:'+esc(r.id)+':'+n+'">'+(raw?'Review link':'+ Add link')+'</button>'
 return '<div class="smLink"><a target="_blank" rel="noopener noreferrer" href="'+esc(href)+'" title="'+esc(href)+'">'+esc(href.slice(8)).replace('/','/<wbr>')+'</a><button aria-label="Copy '+label+'" title="Copy profile link" data-a="socialCopy:'+esc(r.id)+':'+n+'">'+smCopyIcon+'</button></div>'
}
function smCompany(r){
 const name=esc(r.data.name)
 return '<div class="smCompany">'+businessLogo(r)+'<strong>'+name+'</strong>'+(account?.me.role==='viewer'?'':'<button title="Edit profile links" aria-label="Edit links for '+name+'" data-a="socialEdit:'+esc(r.id)+'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4"/></svg></button>')+'</div>'
}
function renderSocial(choice=tableSize()){
 const selected=filters.network?[filters.network]:nets
 const matches=(d,n)=>!filters.missing||socialMissing(d,n)
 const list=rows.filter(({data:d})=>[d.name,d.website,d.url,...selected.map(n=>d[n+'_url'])].join(' ').toLowerCase().includes(query)&&
 (!filters.company||d.name.toLowerCase().includes(filters.company.toLowerCase()))&&selected.some(n=>matches(d,n))).map(r=>({r}))
 activeGrid=gridLayout(nets,list)
 const order=activeGrid.columns.map(i=>nets[i-1]).filter(n=>selected.includes(n))
 activeGrid.social={order}
 const size=choice==='all'?Math.max(1,list.length):choice
 const max=Math.max(1,Math.ceil(list.length/size))
 num=Math.min(num,max)
 const totals=[list.length,0,0]
 for(const {r} of list)for(const n of selected){
  if(socialURL(r.data[n+'_url'],n))totals[1]++
  else if(socialMissing(r.data,n))totals[2]++
 }
 $('#subtitle').textContent=''
 $('#cards').innerHTML=['Businesses','Saved links','Missing links'].map((text,i)=>
 '<div class="smMetric">'+icon([1,3,7][i])+'<div>'+text+'<b>'+totals[i]+'</b></div></div>').join('')
 const controls='<div class="smTools"><input type="search" id="smSearch" aria-label="Search company" placeholder="Search company..." value="'+esc(filters.company||'')+'"><select aria-label="Platform" data-social="network">'+choices(nets,filters.network,'All platforms')+'</select>'+
 '<label><input type="checkbox" data-social="missing" '+(filters.missing?'checked':'')+'> Missing links only</label>'+
 (query||Object.values(filters).some(Boolean)?btn('Clear filters','socialReset','link'):'')+'<span></span>'+btn('Reorder','gridOrder')+btn('Import','import')+btn('Export Excel','export')+'</div>'
 const header=['Company',...order].map(name=>{
  const i=activeGrid.headers.indexOf(name),sorted=activeGrid.index===i
  const mark=i?'<i aria-hidden="true" class="smIcon sm'+i+'">'+socialIcon(name)+'</i>':''
  return '<th scope="col" aria-sort="'+(sorted?(activeGrid.sort.dir===1?'ascending':'descending'):'none')+'">'+btn(mark+name+'<span>'+(sorted?(activeGrid.sort.dir===1?'↑':'↓'):'↕')+'</span>','gridSort:'+i,'gridSort')+'</th>'
 }).join('')
 const body=list.slice((num-1)*size,num*size).map(({r})=>'<tr><td>'+smCompany(r)+'</td>'+
 order.map(n=>'<td>'+socialCell(r,n)+'</td>').join('')+'</tr>').join('')
 const tableHTML='<div class="scroll gridScroll smGrid"><table><thead><tr>'+header+'</tr></thead><tbody>'+body+'</tbody></table></div>'
 $('#panel').innerHTML=controls+(body?tableHTML:'<div class="empty">No matching businesses</div>')+tablePager(list.length,size,max,choice,'main',num,'businesses')

 $('#smSearch').oninput=e=>{
  const {value,selectionStart}=e.target
  filters.company=value
  num=1
  renderSocial(choice)
  $('#smSearch').focus()
  $('#smSearch').setSelectionRange(selectionStart,selectionStart)
 }
}
function editSocial(r,focus){
 if(!r||account?.me.role==='viewer')return
 const dlg=document.createElement('dialog'),d=r.data
 dlg.id='socialEditor'
 dlg.setAttribute('aria-labelledby','smTitle')
 dlg.innerHTML='<form><div class="row"><h2 id="smTitle">Edit profile links</h2><span></span><button type="button" id="smClose" aria-label="Close">&times;</button></div>'+
 '<div class="smIdentity">'+businessLogo(r)+'<strong>'+esc(d.name)+'</strong><output></output></div><progress max="'+nets.length+'"></progress>'+
 nets.map((n,i)=>'<div class="smField"><label for="sm'+i+'"><i class="smIcon sm'+(i+1)+'">'+socialIcon(n)+'</i>'+n+'</label>'+
 '<input id="sm'+i+'" name="'+n+'" inputmode="url" placeholder="Paste profile URL" value="'+esc(d[n+'_url']||'')+'">'+
 '<button type="button" aria-label="Copy '+n+' link">'+smCopyIcon+'</button><a target="_blank" rel="noopener noreferrer" aria-label="Open '+n+' profile">&#8599;</a></div>').join('')+
 '<p role="alert"></p><button type="button" id="smAll">Copy all links</button><div class="row"><span></span><button type="button" id="smCancel">Cancel</button><button class="blue">Save changes</button></div></form>'
 document.body.append(dlg)
 const form=dlg.querySelector('form'),fields=form.elements
 dlg.onclose=()=>{if(dlg.contains(toast))document.body.append(toast);dlg.remove()}
 $('#smClose').onclick=$('#smCancel').onclick=()=>dlg.close()
 function update(){
  const links=[],bad=[]
  for(const n of nets){
   const input=fields[n],href=socialURL(input.value,n)
   const button=input.nextElementSibling,a=button.nextElementSibling
   button.disabled=!href
   button.onclick=()=>copy(href)
   if(href){links.push(href);a.href=href}
   else a.removeAttribute('href')
   const invalid=!!input.value.trim()&&!href
   input.setAttribute('aria-invalid',String(invalid))
   if(invalid)bad.push(n)
  }
  form.querySelector('progress').value=links.length
  form.querySelector('output').textContent=links.length+' of '+nets.length+' links added'
  form.querySelector('[role=alert]').textContent=bad.length?'Check profile URLs for '+bad.join(', ')+'. Use direct profile links.':''
  $('#smAll').disabled=!links.length
  $('#smAll').onclick=()=>copy(links.join('\n'))
 }
 form.oninput=update
 form.onsubmit=async event=>{
  event.preventDefault()
  if(busy)return
  const next=structuredClone(r)
  for(const n of nets){
   const raw=fields[n].value.trim(),href=socialURL(raw,n)
   if(raw&&!href){
    if(raw===(d[n+'_url']||'').trim())continue
    update();fields[n].focus();return
   }
   if(href===(d[n+'_url']||''))continue
   next.data[n+'_url']=href
   next.data[n+'_Date']=today()
  }
  if(await save([next])){document.body.append(toast);dlg.close()}
 }
 update()
 dlg.showModal()
 fields[focus||nets[0]].focus()
}
