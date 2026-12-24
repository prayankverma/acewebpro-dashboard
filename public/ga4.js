'use strict'
let gaStatus={},gaBusy=false,gaError=''
const gaPick={company:'',period:'28',filter:'all'}
function applyGAStatus(){
 if(!gaStatus.configured||!gaStatus.checked)return
 for(const r of rows){
  const status=gaRecord(r).status
  r.data.ga=['Connected','No traffic'].includes(status)?'Connected':status==='No website'?'Not Connected':'Pending'
 }
}
async function syncGA(force=false){
 if(preview||gaBusy||!isOwner()||!gaStatus.configured)return
 if(!force&&Date.now()/1000-(gaStatus.checked||0)<86400)return
 gaBusy=true
 gaError=''
 render()
 try{gaStatus=(await accountRequest(force?'gaSync':'gaDue')).analytics;applyGAStatus()}
 catch(e){gaError=e.message}
 finally{gaBusy=false;if(page===12&&account)render()}
}
function gaRecord(r){
 let host=''
 try{host=new URL(url(scSite(r))).hostname.replace(/^www\./,'').replace(/\.$/,'')}catch{}
 const item=gaStatus.results?.[r.id]
 if(!host)return {status:'No website'}
 return item?.host===host?item:{status:gaStatus.configured?'Awaiting sync':'Not connected'}
}
function gaGroup(item){
 if(item.status==='Connected')return 'verified'
 if(item.status==='No traffic')return 'unknown'
 return 'missing'
}
function gaDay(end,offset){
 return new Date(Date.parse(end)-offset*86400000).toISOString().slice(0,10)
}
function gaTotals(values){
 const [sessions,views,engaged,events]=scSum(values)
 return [sessions,views,sessions?100*engaged/sessions:null,events]
}
function gaSeries(items){
 const reports=new Map()
 for(const item of items)if(item.stream&&item.end&&item.days&&item.status!=='Report failed')reports.set(item.stream,item)
 if(!reports.size)return null
 const end=[...reports.values()].map(x=>x.end).sort()[0],n=+gaPick.period
 const period=offset=>{
  const dates=Array.from({length:n},(_,i)=>gaDay(end,offset+n-1-i))
  const daily=dates.map(day=>scSum([...reports.values()].map(x=>x.days[day])))
  return {dates,daily,values:gaTotals(daily)}
 }
 return {count:reports.size,now:period(0),before:period(n)}
}
function gaNumber(v,i){
 return v==null?'—':i===2?v.toFixed(1)+'%':v.toLocaleString('en-US',{maximumFractionDigits:2})
}
function gaPerformance(data){
 if(!data)return '<section class="scBox scEmpty">No GA4 reports for this selection. Check the website and Google account access below.</section>'
 const {now,before}=data
 const cards=['Sessions','Page views','Engagement rate','Key events'].map((name,i)=>{
  const v=now.values[i],old=before.values[i]
  const diff=v==null||old==null?null:i===2?v-old:old?100*(v-old)/old:null
  const change=diff==null?'No comparison':(diff>0?'+':'')+diff.toFixed(1)+(i===2?' pp':'%')
  return '<div class="scBox scCard">'+name+'<b>'+gaNumber(v,i)+'</b><em class="'+(!diff?'':diff>0?'verified':'missing')+'">'+change+'</em>'+scPlot([now.daily.map(a=>gaTotals([a])[i])],true)+'</div>'
 }).join('')
 const range=p=>p.dates[0]+' – '+p.dates.at(-1)
 const charts=['Daily sessions','Daily page views'].map((name,i)=>'<section class="scBox"><h3>'+name+'</h3>'+scPlot([now,before].map(p=>p.daily.map(row=>row[i])))+'<div class="scLegend"><span>'+range(now)+'</span><span>'+range(before)+'</span></div></section>').join('')
 return '<p>'+data.count+' unique web streams · Compared with the previous '+gaPick.period+' days</p><div class="scMetrics">'+cards+'</div><div class="scCharts" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))">'+charts+'</div>'
}
function renderGA(){
 const info=gaStatus
 const items=rows.map(r=>({r,item:gaRecord(r)}))
 if(!rows.some(r=>r.id===gaPick.company))gaPick.company=''
 const matching=items.filter(({r})=>(r.data.name+' '+scSite(r)).toLowerCase().includes(query))
 const review=matching.filter(({item})=>gaGroup(item)!=='verified')
 const counters=[['all','Businesses','◎'],['verified','Traffic (180 days)','✓'],['unknown','No traffic (180 days)','○'],['missing','Needs review','!']].map(([key,name,symbol])=>{
  const count=key==='all'?matching.length:matching.filter(({item})=>gaGroup(item)===key).length
  return btn('<i>'+symbol+'</i><span><b>'+count+'</b>'+name+'</span>','gaFilter:'+key,'scCount '+key+(gaPick.filter===key?' chosen':''))
 }).join('')
 const list=matching.filter(({r,item})=>(!gaPick.company||r.id===gaPick.company)&&(gaPick.filter==='all'||gaGroup(item)===gaPick.filter))
 const owner=isOwner()&&!preview
 const actions=gaBusy?'Syncing…':owner?(info.oauthReady?btn(info.configured?'Reconnect Google':'Connect Google Analytics','gaConnect'):'')+(info.configured?btn('Sync now','gaSync','blue'):''):''
 const note=info.configured?'Last API check · '+(info.checked?esc(date(info.checked*1000)):'Never'):'Connect a Google account with read access to GA4 properties.'
 const overview='<section class="scBox scVerify"><div class="scTitle"><h2>GA4 website coverage</h2>'+actions+'</div><div class="scSplit"><div class="scCounts">'+counters+'</div><div><h3>Websites to review</h3><div class="scList">'+
 (review.map(({r,item})=>btn('<span>'+esc(scSite(r)||r.data.name)+'</span><em class="'+gaGroup(item)+'">'+esc(item.status)+'</em>','gaCompany:'+r.id,'scRow')).join('')||'<p>No websites to review.</p>')+'</div></div></div></section>'
 const controls='<div class="scControls"><select aria-label="Company" data-ga="company"><option value="">All companies</option>'+items.map(({r})=>'<option value="'+esc(r.id)+'" '+(gaPick.company===r.id?'selected':'')+'>'+esc(r.data.name)+'</option>').join('')+'</select><select aria-label="Period" data-ga="period">'+[7,28,90].map(n=>'<option value="'+n+'" '+(+gaPick.period===n?'selected':'')+'>Last '+n+' days</option>').join('')+'</select>'+btn('Clear filters','gaReset','link')+'</div>'
 const body=list.map(({r,item})=>{
  const values=gaSeries([item])?.now.values||[]
  return [btn(businessLogo(r)+' '+esc(r.data.name),'gaCompany:'+r.id,'link'),link(scSite(r)),esc(item.status),...[0,1,2,3].map(i=>gaNumber(values[i],i)),item.status==='Report failed'?'—':esc(item.end||'—')]
 })
 $('#panel').innerHTML='<div class="scDash">'+overview+'<p>'+note+'</p>'+
 (gaError?'<p role="alert">'+esc(gaError)+'</p>':'')+
 (!info.oauthReady&&owner?'<p>Configure the Google OAuth web client first.</p>':'')+
 (info.partial?'<p>Some property streams could not be checked.</p>':'')+
 (items.some(x=>x.item.status==='Report failed')?'<p>Some reports failed. Check the Google Analytics Data API and property access. Failed reports are excluded.</p>':'')+
 controls+gaPerformance(gaSeries(list.map(x=>x.item)))+'</div>'+
 table(['Company','Website','GA4 status','Sessions','Page views','Engagement rate','Key events','Through'],body)
}
