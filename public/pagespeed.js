'use strict'
let speedState={},speedBusy=false,speedCurrent='',speedMessage=''
const speedCanRun=()=>!preview&&['owner','editor'].includes(account?.me?.role)
const speedItem=r=>speedState.items?.[r.id]||{}
const speedDevices=['mobile','desktop']
const speedPick={device:'both',status:'all'}
function speedBand(n){
 return !Number.isInteger(n)?'none':n>=90?'good':n>=50?'fair':'poor'
}
function speedRing(value,label){
 const band=speedBand(value)
 return '<div class="psiMetric"><div class="psiRing" data-band="'+band+'" style="--score:'+(band==='none'?0:value)+'%"><b>'+(band==='none'?'—':value)+'</b></div><span>'+label+'</span></div>'
}
function speedSummary(){
 const stats=speedDevices.map(device=>{
  const scores=rows.map(r=>speedItem(r)[device]?.score).filter(Number.isInteger)
  return scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):null
 })
 const tested=rows.filter(r=>speedDevices.every(device=>Number.isInteger(speedItem(r)[device]?.score))).length
 const poor=rows.filter(r=>speedDevices.some(device=>speedBand(speedItem(r)[device]?.score)==='poor')).length
 return '<div class="psiTotals"><div>Businesses<b>'+rows.length+'</b><span>'+tested+' tested on both devices</span></div>'+
 stats.map((n,i)=>'<div class="psiAverage">'+speedRing(n,i?'Desktop average':'Mobile average')+'</div>').join('')+
 '<div>Needs attention<b>'+poor+'</b><span>Below 50 on either device</span></div></div>'
}
function speedDevice(r,device){
 const item=speedItem(r),audit=item[device]||{},mobile=device==='mobile'
 const title=mobile?'Mobile':'Desktop',testing=speedCurrent===item.origin&&item.origin
 const caption=audit.checked?(audit.error?'Last successful test · ':'')+date(audit.checked*1000):testing?'Testing…':!item.origin?'No public website':audit.error?'Unavailable':'Not tested'
 const screenshot=audit.preview?'<img loading="lazy" alt="'+title+' homepage preview" src="index.php?api&amp;psiPreview='+encodeURIComponent(r.id)+'&amp;device='+device+'&amp;t='+audit.checked+'">':'<span>Preview unavailable</span>'
 return '<section class="psiDevice"><div class="psiHeading"><b>'+title+'</b><span>'+esc(caption)+'</span></div>'+
 '<div class="psiCategories">'+speedRing(audit.accessibility,'Accessibility')+speedRing(audit['best-practices'],'Best Practices')+speedRing(audit.seo,'SEO')+'</div>'+
 '<div class="psiDetail">'+speedRing(audit.score,'Performance')+'<div class="psiShot '+device+'">'+screenshot+'</div></div>'+
 (audit.error?'<p class="psiError">'+esc(audit.error)+'</p>':'')+'</section>'
}
function speedBusiness(r){
 const item=speedItem(r)
 const devices=speedPick.device==='both'?speedDevices:[speedPick.device]
 const name=esc(r.data.name)
 return '<section class="psiBusiness" data-business="'+esc(r.id)+'"><div class="psiHeading psiBrand">'+businessLogo(r)+'<div><h2>'+name+'</h2>'+
 (item.origin?'<a href="'+esc(item.origin)+'" target="_blank" rel="noopener noreferrer">'+esc(item.origin)+'</a>':'Add a public URL in Website Tracker')+'</div>'+
 '<div class="psiActions">'+(item.origin?'<a href="https://pagespeed.web.dev/analysis?url='+encodeURIComponent(item.origin)+'" target="_blank" rel="noopener noreferrer">Full report ↗</a>':'')+
 (speedCanRun()&&item.origin?'<button data-a="speedCheck:'+esc(r.id)+'" '+(speedBusy?'disabled':'')+'>'+(item.origin===speedCurrent?'Testing…':'Retest')+'</button>':'')+'</div></div>'+
 '<div class="psiDevices">'+devices.map(d=>speedDevice(r,d)).join('')+'</div></section>'
}
function speedMatches(r){
 const item=speedItem(r)
 if(![r.data.name,item.origin,r.data.url,r.data.website].join(' ').toLowerCase().includes(query))return false
 const devices=speedPick.device==='both'?speedDevices:[speedPick.device]
 const state=speedPick.status
 return state==='all'||devices.some(device=>state==='error'?item[device]?.error:speedBand(item[device]?.score)===state)
}
function speedList(){
 const list=rows.filter(speedMatches)
 const choice=tableSize(),size=choice==='all'?Math.max(1,list.length):choice
 const max=Math.max(1,Math.ceil(list.length/size))
 num=Math.min(num,max)
 return (list.slice((num-1)*size,num*size).map(speedBusiness).join('')||'<div class="empty">No matching businesses</div>')+
 tablePager(list.length,size,max,choice,'main',num,'businesses')
}
function speedPause(){
 if(!(speedState.pausedUntil>Date.now()/1000))return ''
 const until=new Date(speedState.pausedUntil*1000).toLocaleTimeString()
 return 'Google rate limit reached. Retry after '+until+'. '+(speedState.keyed?'Check the project quota if this continues.':'No PageSpeed API key configured on the server.')
}
function speedProgress(){
 return esc(speedCurrent?'Testing '+speedCurrent:speedPause()||speedMessage||'Latest available scores · Daily checks')
}
function renderSpeed(){
 const select=(key,label,options)=>'<select aria-label="'+label+'" data-psi="'+key+'">'+Object.entries(options).map(([v,text])=>'<option value="'+v+'" '+(speedPick[key]===v?'selected':'')+'>'+text+'</option>').join('')+'</select>'
 $('#panel').innerHTML='<div class="psiPage"><div id="psiSummary">'+speedSummary()+'</div><div class="psiToolbar">'+
 select('device','Device',{both:'Both devices',mobile:'Mobile',desktop:'Desktop'})+
 select('status','Performance',{all:'All scores',good:'Good · 90–100',fair:'Needs improvement · 50–89',poor:'Poor · 0–49',none:'Not scored',error:'Test failed'})+
 '<div class="psiLegend"><span data-band="poor">0–49</span><span data-band="fair">50–89</span><span data-band="good">90–100</span></div>'+
 '<span id="psiProgress" role="status">'+speedProgress()+'</span></div><div id="psiList">'+speedList()+'</div></div>'
 queueMicrotask(()=>runSpeed())
}
function updateSpeed(changed){
 if(page!==13||!$('#psiSummary'))return
 $('#psiSummary').innerHTML=speedSummary()
 $('#psiProgress').innerHTML=speedProgress()
 const list=$('#psiList')
 if(changed&&speedPick.status!=='all'){
  list.innerHTML=speedList()
  return
 }
 for(const el of document.querySelectorAll('.psiBusiness')){
  const r=rows.find(x=>x.id===el.dataset.business)
  if(!r)continue
  if(changed&&speedItem(r).origin===changed){el.outerHTML=speedBusiness(r);continue}
  const button=el.querySelector('[data-a^="speedCheck:"]')
  if(button){
   button.disabled=speedBusy
   button.textContent=speedItem(r).origin===speedCurrent?'Testing…':'Retest'
  }
 }
}
document.addEventListener('change',e=>{
 const key=e.target.dataset.psi
 if(key==='status'||key==='device'){speedPick[key]=e.target.value;num=1;renderSpeed()}
})
async function runSpeed(id){
 if(page!==13||speedBusy||!speedCanRun()||document.hidden)return
 const now=Date.now()/1000
 if(speedPause()){if(id)notify(speedPause());return}
 const pending=new Map()
 for(const r of rows){
  const item=speedItem(r)
  if(!item.origin||(id?r.id!==id:item.next>now))continue
  if(id&&now-item.attempted<60){notify('Wait one minute between tests.');return}
  pending.set(item.origin,r.id)
 }
 if(!pending.size)return
 speedBusy=true;speedMessage=''
 try{
  for(const [origin,business] of pending){
   if(page!==13||!speedCanRun()||document.hidden)break
   speedCurrent=origin;updateSpeed(origin)
   const {report}=await accountRequest('pageSpeed',{id:business,force:!!id})
   if(report.origin!==origin)continue
   if(report.running)report.next=Date.now()/1000+60
   for(const [key,item] of Object.entries(speedState.items||{})){
    if(item.origin===origin)speedState.items[key]=report
   }
   speedCurrent=''
   speedState.pausedUntil=report.pausedUntil||0
   updateSpeed(origin)
   if(speedPause())break
   if([report.mobile,report.desktop].some(v=>/quota|API access/i.test(v?.error||''))){
    speedMessage='Google paused testing. Check the PageSpeed Insights API key and quota.'
    break
   }
  }
 }catch(e){speedMessage=e.message}
 finally{const last=speedCurrent;speedBusy=false;speedCurrent='';updateSpeed(last)}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&page===13)runSpeed()})
