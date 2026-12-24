'use strict'
let speedState={},speedBusy=false,speedCurrent='',speedMessage=''
const speedCanRun=()=>!preview&&['owner','editor'].includes(account?.me?.role)
const speedItem=r=>speedState.items?.[r.id]||{}
const speedDevices=['mobile','desktop']
const speedPick={sort:'default',status:'all'}
function speedBand(n){
 return !Number.isInteger(n)?'none':n>=90?'good':n>=50?'fair':'poor'
}
function speedRing(value,label){
 const band=speedBand(value)
 return '<div class="psiMetric"><div class="psiRing" data-band="'+band+'" style="--score:'+(band==='none'?0:value)+'%"><b>'+(band==='none'?'—':value)+'</b></div><span>'+label+'</span></div>'
}
const speedViews=new Map()
const speedView=r=>speedViews.get(r.id)||'mobile'
const speedAudit=r=>speedItem(r)[speedView(r)]||{}
function speedSummary(){
 const issues=[]
 for(const r of rows){
  const item=speedItem(r)
  if(!item.origin)continue
  for(const device of speedDevices){
   const audit=item[device]
   if(Number.isInteger(audit?.score)&&audit.score<80)issues.push({r,device,audit,origin:item.origin})
  }
 }
 if(!issues.length)return ''
 issues.sort((a,b)=>a.audit.score-b.audit.score)
 return '<section class="psiFixes"><div class="psiFixTitle"><strong>Recommended fixes ('+issues.length+')</strong><span>Performance below 80 &middot; Lowest scores first</span></div>'+
 '<div class="psiFixScroll" tabindex="0" role="region" aria-label="Recommended fixes"><table aria-label="Performance scores below 80"><thead><tr>'+
 '<th scope="col">Company</th><th scope="col">Device</th><th scope="col" aria-sort="ascending">Score</th><th scope="col">Recommendation</th><th scope="col">Report</th></tr></thead><tbody>'+
 issues.map(({r,device,audit,origin})=>{
  const suggestions=audit.recommendations
  const tip=audit.error?'Last test failed. Retest to update this score.':suggestions?.length?suggestions[0]:
   suggestions?'Open the report to review performance diagnostics.':'Retest to get recommendations for this site.'
  const more=!audit.error&&suggestions?.length>1?'<details><summary>More fixes ('+(suggestions.length-1)+')</summary>'+suggestions.slice(1).map(t=>'<div>'+esc(t)+'</div>').join('')+'</details>':''
  return '<tr><td><p class="psiCompany">'+esc(r.data.name)+'</p></td><td>'+(device==='mobile'?'Mobile':'Desktop')+'</td>'+
   '<td><b data-band="'+speedBand(audit.score)+'">'+audit.score+'</b>'+(audit.error?'<small>Last saved</small>':'')+'</td>'+
   '<td class="psiAdvice">'+esc(tip)+more+'</td><td><a target="_blank" rel="noopener noreferrer" href="https://pagespeed.web.dev/analysis?url='+encodeURIComponent(origin)+'&amp;form_factor='+device+'">Full report &#8599;</a></td></tr>'
 }).join('')+'</tbody></table></div></section>'
}
function speedBusiness(r){
 const item=speedItem(r),device=speedView(r),audit=speedAudit(r),name=esc(r.data.name),testing=item.origin&&speedCurrent===item.origin
 const shot=audit.preview?'<img loading="lazy" alt="'+device+' homepage preview" src="index.php?api&amp;psiPreview='+encodeURIComponent(r.id)+'&amp;device='+device+'&amp;t='+audit.checked+'">':'<span>Preview unavailable</span>'
 const delta=audit.score-audit.history?.at(-1)
 const change=Number.isFinite(delta)?'<span class="psiDelta" data-band="'+(delta>0?'good':delta<0?'poor':'none')+'">'+(delta>0?'+':'')+delta+' since last test</span>':''
 const caption=audit.checked?(audit.error?'Last success ':'Tested ')+date(audit.checked*1000):!item.origin?'No public website':testing?'Testing…':audit.error?'Unavailable':'Not tested'
 const toggle=speedDevices.map(d=>'<button type="button" data-device="'+d+'" aria-pressed="'+(device===d)+'"><svg aria-hidden="true" viewBox="0 0 20 20">'+(d==='mobile'?'<rect x="5" y="1" width="10" height="18" rx="2"/><path d="M9 16h2"/>':'<rect x="1" y="3" width="18" height="12" rx="2"/><path d="M10 15v3M6 18h8"/>')+'</svg>'+(d==='mobile'?'Mobile':'Desktop')+'</button>').join('')
 return '<section class="psiBusiness" data-business="'+esc(r.id)+'"><div class="psiBrand">'+businessLogo(r)+'<div class="psiName"><p class="psiCompany">'+name+'</p>'+
 (item.origin?'<a href="'+esc(item.origin)+'" target="_blank" rel="noopener noreferrer">'+esc(new URL(item.origin).hostname)+'</a>':'Add a URL in Website Tracker')+'</div>'+
 '<div class="psiSwitch" role="group" aria-label="'+name+' device">'+toggle+'</div></div>'+
 '<div class="psiBody"><div class="psiShot '+device+'">'+shot+'</div><div class="psiScores">'+speedRing(audit.score,'Performance')+speedRing(audit.accessibility,'Accessibility')+speedRing(audit['best-practices'],'Best Practices')+speedRing(audit.seo,'SEO')+'</div></div>'+
 (audit.error?'<div class="psiError">'+esc(audit.error)+'</div>':'')+
 '<div class="psiFoot"><span>'+esc(caption)+'</span>'+change+'<div class="psiActions">'+
 (speedCanRun()&&item.origin?'<button data-a="speedCheck:'+esc(r.id)+'" '+(speedBusy?'disabled':'')+'>'+(testing?'Testing…':'Retest')+'</button>':'')+
 (item.origin?'<a href="https://pagespeed.web.dev/analysis?url='+encodeURIComponent(item.origin)+'&amp;form_factor='+device+'" target="_blank" rel="noopener noreferrer">Full report ↗</a>':'')+'</div></div></section>'
}
function speedList(){
 const list=rows.filter(r=>{
  const a=speedAudit(r),state=speedPick.status
  return [r.data.name,speedItem(r).origin,r.data.website,r.data.url].join(' ').toLowerCase().includes(query)&&(state==='all'||(state==='error'?a.error:speedBand(a.score)===state))
 })
 if(speedPick.sort==='name')list.sort((a,b)=>a.data.name.localeCompare(b.data.name))
 else if(speedPick.sort!=='default'){
  const dir=speedPick.sort==='low'?1:-1
  list.sort((a,b)=>(dir* (speedAudit(a).score??(dir*101)))-(dir*(speedAudit(b).score??(dir*101))))
 }
 const choice=tableSize(),size=choice==='all'?Math.max(1,list.length):choice
 const max=Math.max(1,Math.ceil(list.length/size))
 num=Math.min(num,max)
 return '<div class="psiGrid">'+(list.slice((num-1)*size,num*size).map(speedBusiness).join('')||'<div class="empty">No matching businesses</div>')+'</div>'+tablePager(list.length,size,max,choice,'main',num,'websites')
}
function speedPause(){
 if(!(speedState.pausedUntil>Date.now()/1000))return ''
 const until=new Date(speedState.pausedUntil*1000).toLocaleTimeString()
 return 'Google rate limit reached. Retry after '+until+'. '+(speedState.keyed?'Check the project quota if this continues.':'No PageSpeed API key configured on the server.')
}
function speedProgress(){
 return esc(speedCurrent?'Testing '+speedCurrent:speedPause()||speedMessage||'Daily checks for mobile and desktop')
}
function renderSpeed(){
 const select=(key,label,options)=>'<select aria-label="'+label+'" data-psi="'+key+'">'+Object.entries(options).map(([v,text])=>'<option value="'+v+'" '+(speedPick[key]===v?'selected':'')+'>'+text+'</option>').join('')+'</select>'
 $('#subtitle').textContent=rows.length+' websites · Mobile and desktop performance'
 $('#panel').innerHTML='<div class="psiPage"><div class="psiTop"><span id="psiProgress" role="status">'+speedProgress()+'</span>'+
 (speedCanRun()?'<button id="psiAll" '+(speedBusy?'disabled':'')+'>↻ Retest all</button>':'')+'</div><div id="psiSummary">'+speedSummary()+'</div><div class="psiToolbar"><strong>Website results</strong>'+
 '<input type="search" id="psiSearch" aria-label="Search websites" placeholder="Search websites…" value="'+esc($('#search').value)+'">'+
 select('status','Performance',{all:'All scores',good:'Good',fair:'Needs improvement',poor:'Poor',none:'Not scored',error:'Test failed'})+
 select('sort','Sort websites',{default:'Sort by score',low:'Lowest first',high:'Highest first',name:'Company A–Z'})+'</div><div id="psiList">'+speedList()+'</div></div>'
 $('#psiSearch').oninput=e=>{
  $('#search').value=e.target.value
  query=e.target.value.trim().toLowerCase();num=1;$('#psiList').innerHTML=speedList()
 }
 $('#psiAll')?.addEventListener('click',()=>runSpeed(null,true))
 queueMicrotask(()=>runSpeed())
}
function updateSpeed(){
 if(page!==13||!$('#psiSummary'))return
 $('#psiSummary').innerHTML=speedSummary()
 $('#psiProgress').innerHTML=speedProgress()
 if($('#psiAll'))$('#psiAll').disabled=speedBusy
 $('#psiList').innerHTML=speedList()
}
document.addEventListener('click',e=>{

 const button=e.target.closest('.psiSwitch [data-device]')
 if(!button)return
 const id=button.closest('.psiBusiness').dataset.business
 const r=rows.find(x=>String(x.id)===id)
 if(!r)return
 speedViews.set(r.id,button.dataset.device)
 updateSpeed()
 const card=Array.from(document.querySelectorAll('.psiBusiness')).find(el=>el.dataset.business===id)
 card?.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
})
document.addEventListener('change',e=>{
 const key=e.target.dataset.psi
 if(key==='status'||key==='sort'){speedPick[key]=e.target.value;num=1;renderSpeed()}
})
async function runSpeed(id,all=false){
 if(page!==13||speedBusy||!speedCanRun()||document.hidden)return
 const now=Date.now()/1000
 if(speedPause()){if(id||all)notify(speedPause());return}
 const pending=new Map()
 for(const r of rows){
  const item=speedItem(r)
  if(!item.origin||(id?String(r.id)!==id:all?now-item.attempted<60:item.next>now))continue
  if(id&&now-item.attempted<60){notify('Wait one minute between tests.');return}
  pending.set(item.origin,r.id)
 }
 if(!pending.size){if(all)notify('No eligible websites. Allow one minute between tests.');return}
 speedBusy=true;speedMessage=''
 try{
  for(const [origin,business] of pending){
   if(page!==13||!speedCanRun()||document.hidden)break
   speedCurrent=origin;updateSpeed(origin)
   const {report}=await accountRequest('pageSpeed',{id:business,force:all||!!id})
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
