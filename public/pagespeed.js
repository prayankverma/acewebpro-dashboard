'use strict'
let speedState={},speedBusy=false,speedCurrent='',speedMessage=''
const speedCanRun=()=>!preview&&['owner','editor'].includes(account?.me?.role)
const speedItem=r=>speedState.items?.[r.id]||{}
function speedValues(r){
 const item=speedItem(r)
 return [item.mobile?.score,item.desktop?.score,item.attempted]
}
function speedBadge(item,device){
 const value=item[device],n=value?.score
 if(!Number.isInteger(n))return '<span class="psiEmpty">'+(value?.error?'Unavailable':'—')+'</span>'
 const label=n>=90?'Good':n>=50?'Needs improvement':'Poor'
 const tested=esc(date(value.checked*1000))
 return '<span class="psiScore" data-level="'+(n>=90?'good':n>=50?'fair':'poor')+'" title="'+label+' · '+tested+'">'+n+'<small>/100</small></span>'+
 (value.error?'<div class="psiOld">Last good test<br>'+tested+'</div>':'')
}
function speedContent(r,key){
 const item=speedItem(r)
 if(!item.origin)return key==='test'?'No public URL':'—'
 if(key!=='test')return speedBadge(item,key)
 const errors=[...new Set([item.mobile?.error,item.desktop?.error].filter(Boolean))]
 const note=speedCurrent===item.origin?'Testing…':item.running?'Test in progress':item.attempted?date(item.attempted*1000):'Not tested'
 return '<div>'+esc(note)+'</div>'+errors.map(error=>'<div class="psiOld">'+esc(error)+'</div>').join('')+
 (speedCanRun()?'<button class="link" data-a="speedCheck:'+esc(r.id)+'" '+(speedBusy?'disabled':'')+'>Retest</button>':'')+
 '<a class="psiReport" target="_blank" rel="noopener noreferrer" href="https://pagespeed.web.dev/analysis?url='+encodeURIComponent(item.origin)+'">PageSpeed ↗</a>'
}
function speedCells(r){
 return ['mobile','desktop','test'].map(key=>'<div data-speed="'+key+'" data-business="'+esc(r.id)+'">'+speedContent(r,key)+'</div>')
}
function speedSummary(){
 const sites=rows.filter(r=>speedItem(r).origin)
 const tested=sites.filter(r=>speedValues(r).slice(0,2).every(Number.isInteger)).length
 const attention=sites.filter(r=>speedValues(r).slice(0,2).some(v=>Number.isInteger(v)&&v<50)).length
 return '<b>Homepage performance</b><span>'+tested+' of '+sites.length+' scored</span><span>'+attention+' below 50</span>'+
 '<span class="psiLegend">0–49 Poor · 50–89 Needs improvement · 90–100 Good</span>'+
 (speedCurrent?'<span>Testing '+esc(speedCurrent)+'</span>':'')+
 (speedMessage?'<span>'+esc(speedMessage)+'</span>':'')
}
function speedPanel(){
 return '<section id="psiSummary" aria-live="polite">'+speedSummary()+'</section>'
}
function updateSpeed(){
 if(page!==2||!$('#psiSummary'))return
 $('#psiSummary').innerHTML=speedSummary()
 document.querySelectorAll('#panel [data-speed]').forEach(el=>{
  const r=rows.find(row=>row.id===el.dataset.business)
  if(r)el.innerHTML=speedContent(r,el.dataset.speed)
 })
}
async function runSpeed(id){
 if(page!==2||speedBusy||!speedCanRun()||document.hidden)return
 const now=Date.now()/1000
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
   if(page!==2||!speedCanRun()||document.hidden)break
   speedCurrent=origin;updateSpeed()
   const {report}=await accountRequest('pageSpeed',{id:business,force:!!id})
   if(report.origin!==origin)continue
   if(report.running)report.next=Date.now()/1000+60
   for(const [key,item] of Object.entries(speedState.items||{})){
    if(item.origin===origin)speedState.items[key]=report
   }
   if([report.mobile,report.desktop].some(v=>/quota|API access/i.test(v?.error||''))){
    speedMessage='Google paused testing. Check the PageSpeed Insights API key and quota.'
    break
   }
  }
 }catch(e){speedMessage=e.message}
 finally{speedBusy=false;speedCurrent='';updateSpeed()}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&page===2)runSpeed()})
