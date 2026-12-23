'use strict'
let scFilter='review'
const scPick={company:'',period:'28',compare:'previous'}
const scSite=r=>(r.data.url||'').trim()||r.data.website||''
function scHistory(r){
 const h=scStatus.history?.[r.id]
 return h?.site===scSite(r)?h:null
}
function scVerification(r){
 if(!scSite(r))return 'unknown'
 if(scStatus.configured&&scHistory(r)&&scResult(r)!=='Sync failed')return 'verified'
 if(r.data.gsc==='Not Verified')return 'missing'
 if(scStatus.configured&&scStatus.checked){
  return 'unknown'
 }
 return r.data.gsc==='Verified'?'verified':'unknown'
}
function scOverview(){
 const names={all:'Total websites',verified:'Verified',missing:'Not verified',unknown:'Access unknown'}
 const items=rows.map(r=>({r,status:scVerification(r)}))
 const selected=items.filter(x=>scFilter==='all'||(scFilter==='review'?x.status!=='verified':x.status===scFilter))
 const counters=Object.entries(names).map(([key,name])=>{
  const count=key==='all'?items.length:items.filter(x=>x.status===key).length
  const symbol={all:'&#9678;',verified:'&#10003;',missing:'&#10005;',unknown:'?'}[key]
  return btn('<i>'+symbol+'</i><span><b>'+count+'</b>'+name+'</span>','scReview:'+key,'scCount '+key+(scFilter===key?' chosen':''))
 }).join('')
 const review=selected.map(({r,status})=>{
  const name=scSite(r).replace(/^https?:\/\//i,'').replace(/\/$/,'')||r.data.name
  return btn('<span>'+esc(name)+'</span><em class="'+status+'">'+(!scSite(r)?'No website':names[status])+'</em>','view:'+r.id+':5','scRow')
 }).join('')
 const title=scFilter==='review'?'Websites to review':scFilter==='all'?'All websites':names[scFilter]
 return '<section class="scBox scVerify"><div class="scTitle"><h2>Website verification</h2>'+
 (isOwner()&&scStatus.oauthReady&&!scBusy?btn(scStatus.oauth?'Reconnect Google':'Connect Google','scConnect'):'')+
 (isOwner()&&scStatus.configured?(scBusy?'Syncing…':btn('Sync now','scSync','blue')):'')+
 '</div><div class="scSplit"><div class="scCounts">'+counters+'</div><div><div class="scTitle"><h3>'+title+'</h3>'+
 (scFilter==='review'?btn('View all '+rows.length,'scReview:all','link'):btn('Needs review','scReview:review','link'))+
 '</div><div class="scList">'+(review||'<p>No websites in this group.</p>')+'</div></div></div></section>'
}
function scSum(list){
 return list.reduce((acc,v)=>{if(v) v.forEach((n,i)=>acc[i]+=n);return acc},[0,0,0,0,0,0])
}
function scStats(a){
 return a?[a[0],a[1],a[1]?100*a[0]/a[1]:null,a[1]?a[2]/a[1]:null]:[null,null,null,null]
}
function scSeries(records){
 const days={},seen=new Set()
 let count=0,cached=false
 for(const r of records){
  const h=scHistory(r)
  if(!h||seen.has(h.property)||!Object.keys(h.days).length)continue
  seen.add(h.property);count++
  if(scResult(r)==='Sync failed')cached=true
  for(const [date,values] of Object.entries(h.days))days[date]=scSum([days[date],values])
 }
 const end=Object.keys(days).sort().pop()
 if(!end)return null
 const length=+scPick.period
 const dates=offset=>Array.from({length},(_,i)=>new Date(Date.parse(end)-(offset+length-1-i)*86400000).toISOString().slice(0,10))
 const current=dates(0),prior=dates(scPick.compare==='year'?365:length)
 const build=range=>{
  const daily=range.map(k=>days[k]||null)
  return {range,daily,total:daily.some(Boolean)?scSum(daily):null}
 }
 return {now:build(current),before:build(prior),count,cached}
}
function scPlot(series,mini=false){
 const w=mini?100:620,h=mini?38:172
 const max=Math.max(1,...series.flatMap(a=>a))
 const line=(a,j)=>{
  let gap=true
  const d=a.map((n,i)=>{
   if(n==null){gap=true;return ''}
   const x=i*w/(a.length-1),y=h-h*n/max,move=gap
   gap=false
   return (move?'M':'L')+x.toFixed(1)+' '+y.toFixed(1)+(move?'l0.1 0':'')
  }).join(' ')
  return '<path d="'+d+'" stroke="'+(j?'#8899b4':'#215ef4')+'" '+(j?'stroke-dasharray="6 6"':'')+'/>'
 }
 const grid=mini?'':[0,0.5,1].map(v=>'<path stroke="#e8edf5" stroke-width="1" d="M0 '+v*h+'h620"/><text x="-9" y="'+(v*h+4)+'" text-anchor="end">'+Math.round((1-v)*max).toLocaleString('en-US')+'</text>').join('')
 return '<svg aria-hidden="true" viewBox="'+(mini?'-3 -3 106 44':'-65 -9 700 194')+'" fill="none" stroke-linecap="round" stroke-width="'+(mini?2:3)+'">'+grid+series.map(line).reverse().join('')+'</svg>'
}
function scCards(data){
 const curr=scStats(data?.now.total),old=scStats(data?.before.total)
 return ['Clicks','Impressions','CTR','Avg. position'].map((label,i)=>{
  const n=curr[i],p=old[i],diff=n!=null&&p!=null?(i<2?(p?100*(n-p)/p:null):n-p):null
  const change=diff==null?'No comparison':(diff>0?'+':'')+Number(diff.toFixed(2))+(i===2?' pp':i===3?' positions':'%')
  const tone=!diff?'':(i===3?diff<0:diff>0)?'verified':'missing'
  const v=n==null?'—':i<2?n.toLocaleString('en-US'):n.toFixed(i===2?2:1)+(i===2?'%':'')
  return '<div class="scBox scCard">'+label+'<b>'+v+'</b><em class="'+tone+'">'+change+'</em>'+(data?scPlot([data.now.daily.map(a=>scStats(a)[i])],true):'')+'</div>'
 }).join('')
}
function scCharts(data){
 if(!data)return '<section class="scBox scEmpty">No synced history for this selection. Daily clicks and device charts appear after Google returns data.</section>'
 const {now,before}=data
 const dates=x=>x.range[0]+' – '+x.range.at(-1)
 const line=scPlot([now,before].map(x=>x.daily.map(a=>a?.[0])))
 const pct=now.total.slice(3).map(n=>now.total[0]?100*n/now.total[0]:0)
 const ring=now.total[0]?'conic-gradient(#215ef4 '+pct[0]+'%,#00af99 0 '+(pct[0]+pct[1])+'%,#ffb11b 0)':'#edf1f7'
 const legend=['Mobile','Desktop','Tablet'].map((s,i)=>'<div><i></i>'+s+' <b>'+pct[i].toFixed(1)+'%</b></div>').join('')
 return '<div class="scCharts"><section class="scBox"><h3>Daily clicks</h3>'+line+'<div class="scLegend"><span>'+dates(now)+' · '+now.total[0].toLocaleString()+'</span><span>'+dates(before)+' · '+(before.total?before.total[0].toLocaleString():'No data')+'</span></div></section>'+
 '<section class="scBox"><h3>Clicks by device</h3><div class="scDevices"><div class="scRing" style="background:'+ring+'"><b>'+now.total[0].toLocaleString()+'</b></div><div>'+legend+'</div></div></section></div>'
}
function scPanel(){
 if(!rows.some(r=>r.id===scPick.company))scPick.company=''
 const records=rows.filter(r=>!scPick.company||r.id===scPick.company)
 const data=scSeries(records)
 const select=(k,name,items)=>'<select aria-label="'+name+'" data-sc="'+k+'">'+items.map(([v,t])=>'<option value="'+esc(v)+'" '+(scPick[k]===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>'
 const note=scStatus.configured?(scStatus.oauth?'Google OAuth':'Service account')+' · Last API check: '+(scStatus.checked?esc(date(scStatus.checked*1000)):'Never'):'Google API disconnected · Saved verification statuses'
 return '<div class="scDash">'+scOverview()+'<p>'+note+' · Missing access does not prove a site is unverified.</p><div class="scControls">'+
 select('company','Company',[['','All companies'],...rows.map(r=>[r.id,r.data.name])])+select('period','Reporting period',['7','28','90'].map(v=>[v,'Last '+v+' days']))+
 select('compare','Comparison',[['previous','Compare: Previous '+scPick.period+' days'],['year','Compare: 365 days earlier']])+'</div>'+
 (data?'<p>'+data.count+' properties with history · Latest reported day '+data.now.range.at(-1)+' · Gaps indicate missing data'+(data.cached?' · Includes cached data after sync failure':'')+'</p>':'')+
 '<div class="scMetrics">'+scCards(data)+'</div>'+scCharts(data)+'</div>'
}
