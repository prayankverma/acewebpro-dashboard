'use strict';
function apiManaged(k){return scManaged.has(k)||(k==='ga'&&gaStatus.configured&&gaStatus.checked)}
const scManaged=new Set(['gsc','scDate','scClicks','scViews','scPosition','scMap','scNotes'])
function networkGroup(n){
 return [n,['url:Profile URL','user:Username','email:Registered email','phone:Registered phone','status:Account status','Date:Last updated','notes:Remarks'].map(x=>n+'_'+x).join('|')]
}
const $=s=>document.querySelector(s), esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'),
pages=['Dashboard','Businesses','Website Tracker','Social Media Tracker','GMB Tracker',null,'Settings','Domains & Hosting',null,'Activity','Users','Search Console','Google Analytics','PageSpeed Insights','Enquiry Tracker'],
nets=['Facebook','Instagram','LinkedIn','YouTube','X','TikTok'],
paths=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M3 21V4h12v17M15 9h6v12H2M7 8h4M7 12h4M7 16h4','M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2Q3 12 12 22Q21 12 12 2','M8 11l8-5M8 13l8 5M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0','M20 10Q20 15 12 22Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0','M3 17h18l-2-5V9a7 7 0 0 0-14 0v3zM10 20q2 3 4 0','M3 6h18M3 12h18M3 18h18M8 4v4M16 10v4M10 16v4','M2 20L12 3l10 17zM12 9v4M12 16v.2','M4 12l5 5L20 6','M12 3v9l5 3M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0','M4 20V12M11 20V4M18 20V8','M2 19a10 10 0 1 1 20 0H2ZM12 15l5-6M11 15a1 1 0 1 0 2 0 1 1 0 1 0-2 0'],
icon=n=>'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[n]+'"/></svg>',
groups=[
['Original business details','name:Business name|phone:Primary phone|email:Business email|website:Website URL|address:Full address|notes:Business notes'],
['Website details','url:Website URL|site:Website status|tech:Technology used|provider:Domain provider|domainDate:Domain expiry|host:Hosting provider|hostDate:Hosting expiry|ssl:SSL status|sslDate:SSL expiry|ga:Google Analytics (GA4)|gsc:Google Search Console|backupDate:Last backup|webDate:Last updated|webNotes:Website notes'],
...nets.slice(0,-1).map(networkGroup),
['Business information','gName:Business name on Google|maps:Google Maps URL|category:Primary category|secondary:Secondary categories|gmb:Verification status|profile:Profile status|listing:Listing ID'],
['Current contact details','gPhone:Primary phone|additional:Additional phone|gEmail:Business email|gWeb:Current website URL|whatsapp:WhatsApp number|booking:Booking URL|gAddress:Current address|city:City|state:State|country:Country|postal:Postal code|areas:Service areas|hours:Opening hours'],
['Additional information','rating:Google rating|reviews:Total reviews|verifiedDate:Last verified|checkedDate:Last checked|method:Verification method|pending:Pending changes|internal:Internal notes'],
['Search performance','scDate:Report date|scClicks:Clicks|scViews:Impressions|scPosition:Average position|scMap:Sitemap status|scNotes:Search Console notes'],
// Keep legacy workbook columns in place.
networkGroup('TikTok')
].map(([title,s])=>[title,Object.fromEntries(s.split('|').map(f=>f.split(':')))]),
labels=Object.assign({},...groups.map(x=>x[1])),contacts=Object.keys(groups[8][1]),
options={scMap:['Success','Pending','Has errors','Could not fetch','Not submitted'],site:['Live','In Development','Under Review','Down / Issue','Offline'],ga:['Connected','Not Connected','Pending'],gsc:['Verified','Pending','Not Verified'],gmb:['Verified','Pending','Not Verified'],ssl:['Valid','Expired','Missing','Pending'],profile:['Active','Suspended','Verification Pending','Closed','Duplicate'],...Object.fromEntries(nets.map(n=>[n+'_status',['Active','Pending','Missing','Suspended','N/A']]))},
preview=!!window.samples,drawer=$('#drawer'),login=$('#login'),day=86400000,
today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10),
date=t=>workspaceDate(t),
pref=JSON.parse(localStorage.getItem('acePref')||'{"size":10,"days":30}'),
defaults=()=>Object.fromEntries(Object.keys(labels).map(k=>[k,''])),
newRow=()=>({id:crypto.randomUUID(),rev:0,data:defaults(),log:[],time:Date.now()}),
social=d=>nets.filter(n=>socialURL(d[n+'_url'],n)).length,
tone=v=>['Live','Success','Verified','Active','Valid','Connected'].includes(v)?'green':['In Development','Under Review','Pending'].includes(v)?'amber':['','N/A',undefined].includes(v)?'grey':'red',
btn=(s,a,c='')=>'<button type="button" class="'+c+'" data-a="'+a+'">'+s+'</button>',
url=v=>{try{let u=new URL(/^https?:\/\//i.test(v)?v:'https://'+v);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}},
link=v=>v&&url(v)?'<a href="'+esc(url(v))+'" target="_blank" rel="noopener noreferrer">'+esc(v)+' ↗</a>':'—',
normal=(k,v)=>{v=(v||'').trim();if(k==='phone')return v.replace(/\D/g,'');if(k==='website'&&url(v)){let u=new URL(url(v));return u.host.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')+u.search}return v.toLowerCase().replace(/[,\.\s]+/g,' ').trim()},
pairs=[['phone','gPhone','Phone'],['website','gWeb','Website'],['address','gAddress','Address']],
diff=(d,a,b)=>!!d[a]&&!!d[b]&&normal(a,d[a])!==normal(a,d[b]),
changed=r=>r.log.some(([k,,,t])=>contacts.includes(k)&&t>Number(r.data.ack||0)),
issue=d=>['Down / Issue','Offline','Under Review'].includes(d.site)||['Expired','Missing'].includes(d.ssl)||['domainDate','hostDate','sslDate'].some(k=>expiry(d,k)&&expiry(d,k)<today()),
metrics=[['Total Businesses',1,'purple',()=>true],['Live Websites',2,'green',d=>d.site==='Live'],['Website Issues',7,'red',issue],['GMB Verified',4,'green',d=>d.gmb==='Verified'],['GMB Pending',9,'amber',d=>d.gmb==='Pending'],['Social Profiles',3,'purple',social],['GA Connected',10,'amber',d=>d.ga==='Connected'],['GSC Verified',8,'green',d=>d.gsc==='Verified']];
const toast=$('#toast');
let scStatus={},scBusy=false
function scResult(r){return scStatus.results?.[r.id]||'Not synced'}
async function syncSearch(force=false){
 if(preview||!isOwner()||!scStatus.configured||scBusy||busy||drawer.open)return
 if(!force&&scStatus.history&&Date.now()/1000-(scStatus.checked||0)<86400)return
 scBusy=true
 render()
 try{await api(force?'scSync':'scDue')}
 catch(e){notify(e.message)}
 finally{scBusy=false;if(account)render()}
}
let rows=[],page=0,filters={},metric=-1,num=1,draft,tab=0,query='',timer,busy=false;
function notify(s){let t=toast;(document.querySelector('dialog[open]')||document.body).append(t);t.textContent=s;clearTimeout(timer);timer=setTimeout(()=>t.textContent='',3600)}
async function api(op='list',items=[],password=''){
 if(preview){
  for(let r of items){let old=rows.find(x=>x.id===r.id);if(old&&r.rev!==old.rev)throw Error('Stale record');
   if(op==='delete'){rows=rows.filter(x=>x.id!==r.id);continue}
   let t=Date.now(),log=old?[...Object.keys(r.data).filter(k=>old.data[k]!==r.data[k]).map(k=>[k,old.data[k],r.data[k],t]),...old.log]:[];
   rows=[{...r,time:t,rev:r.rev+1,log},...rows.filter(x=>x.id!==r.id)]
  }return true
 }
 let res=await fetch('index.php?api',{method:'POST',headers:{'X-Ace':'1','Content-Type':'application/json'},body:JSON.stringify({op,password,rows:items.map(({id,rev,data,logo,logoChanged})=>({id,rev,data,...(logoChanged?{logo:logo||""}:{})}))})});
 if(!res.ok)throw Error('Server error '+res.status);
 let out=await res.json();if(out.error)throw Error(out.error);
 return applyDashboard(out,op)
}
function applyDashboard(out,op='list'){
 if(op==='logout'){location.reload();return false}
 if(out.login){clearReports();speedState={};resetGBP();$('#profileAudit')?.close();gaStatus={};$('#socialEditor')?.close();scStatus={};scFilter='review';scPick.company='';document.body.classList.add('locked');authState=out;account=null;page=0;draft=null;portfolio={domains:[]};hostMessage="";rows=[];drawer.close();drawer.innerHTML='';signForm();return false}
 speedState=out.speed||{};gbpConfig=out.gbp||{};gaStatus=out.analytics||{};scStatus=out.searchConsole||{};account=out.account;portfolio=out.portfolio||{domains:[]};hostMessage="";rows=out.rows.map(r=>({...r,log:r.log.filter(([k])=>!['task','dueDate','stage'].includes(k)),data:{...defaults(),...r.data}}));applyGAStatus();login.close();login.innerHTML='';document.body.classList.remove('locked');if(op==="login"||op==="list"){setTimeout(checkDaily,100);if(isOwner())businessSnapshots('due')}return true
}
async function save(items,op='save'){
 if(busy)return;busy=true;
 try{if(await api(op,items)){drawer.close();render();notify(op==='delete'?'Business deleted':'Changes saved');return true}}catch(e){notify(e.message)}finally{busy=false}
}
function choices(list,v,blank){return [blank,...list].map((x,i)=>'<option value="'+(i?esc(x):'')+'" '+(i&&x===v?'selected':'')+'>'+esc(x)+'</option>').join('')}
function pill(r,k){
 if(!fieldAccess(k))return '&mdash;'
 let v=k==='gmb'?gbpDisplay(r).gmb:r.data[k]
 if(apiManaged(k)||(k==='gmb'&&gbpConfig.configured&&gbpReport.checked))return '<span class="pill '+tone(v)+'">'+esc(v||'—')+'</span>'
 return '<select aria-label="'+esc(labels[k])+'" '+(account?.me.role==="viewer"?"disabled ":"")+'data-id="'+r.id+'" data-key="'+k+'" class="pill '+tone(v)+'">'+choices(options[k],v,'—')+'</select>'}
function table(headers,body){
 const unit={User:'users',Domain:'domains',Field:headers[1]==='Original'?'fields':'changes'}[headers[0]]||'records'
 const choice=tableSize(unit),size=choice==='all'?Math.max(1,body.length):choice
 const lines=body.map((line,i)=>'<tr'+(i>=size?' hidden':'')+'>'+line.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')
 return '<div class=scroll><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+lines+'</tbody></table></div>'+
 tablePager(body.length,size,Math.max(1,Math.ceil(body.length/size)),choice,unit,1,unit)
}
function historyCells([k,a,b,t,actor]){return [esc(domainLabel(k)),esc(auditActivity(k,a)||'-'),esc(auditActivity(k,b)||'-'),date(t),!actor&&isConfirmedHistory(t)?'<span title="Historical attribution confirmed by the owner">'+esc(activityAuthor(actor,t))+'</span>':esc(activityAuthor(actor,t))]}
let portfolio={domains:[]}, hostBusy=false, hostMessage=''
function businessDomain(d){
 const raw=(d.manualDomain||d.url||d.website||'').trim()
 try{return new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw).hostname.toLowerCase().replace(/^www\./,'').replace(/\.$/,'')}catch{return ''}
}
function matched(d){return portfolio.domains.find(x=>x.domain===businessDomain(d))}
function expiry(d,k){return k==='domainDate'?(matched(d)?.expiry||d[k]):d[k]}
function remaining(v){
 if(!v)return '—'
 const n=(Date.parse(v)-Date.parse(today()))/day
 if(!Number.isFinite(n))return '—'
 return '<span class="pill '+(n<0?'red':n<=pref.days?'amber':'green')+'">'+(n<0?-n+' days overdue':n===0?'Today':n+' days')+'</span>'
}
function hostPanel(){if(!isOwner()&&!preview)return '';
 const hp=portfolio, ready=!preview&&hp.configured&&!hostBusy
 const button=(name,op,enabled=ready)=>'<button '+(enabled?'':'disabled')+' class="'+(op==='sync'?'blue':'')+'" data-a="hp:'+op+'">'+name+'</button>'
 const linked=new Map()
 for(const r of rows)for(const item of domainRows(r)){
 if(!linked.has(item.name))linked.set(item.name,[])
 linked.get(item.name).push(r)
 }
 const matches=hp.domains.map(x=>({...x,links:linked.get(x.domain)||[]}))
 const missing=matches.filter(x=>!x.links.length).length
 return `<div class="hp"><div class="row"><h2>Hostinger</h2><span></span><b class="pill ${hp.error?'red':hp.configured?'green':'grey'}">${preview?'Preview':hp.error?'Sync failed':hp.configured?'Token configured':'Not configured'}</b></div>
 <p>${preview?'Open the PHP dashboard to connect. This preview cannot access your token.':!hp.configured?'Run Connect-Hostinger.cmd locally and restart the dashboard, or set ACE_HOSTINGER_TOKEN on the server.':'Read-only domain portfolio. Synced dates take priority. Manual dates are preserved.'}</p>
 <div class="hpActions">${button('Test connection','hostTest')}${button(hostBusy?'Working…':'Sync now','sync')}${button(hp.daily?'Disable daily sync':'Enable daily sync',hp.daily?'dailyOff':'dailyOn',ready||(!preview&&!hostBusy&&hp.daily))}</div>
 <p>Last successful sync · ${hp.synced?date(hp.synced):'Never'} &nbsp; / &nbsp; Daily sync ${hp.daily?'on · while signed in':'off'}</p>
 <div role="status">${esc(hostMessage)}</div>${hp.error?'<p class="red">'+esc(hp.error)+' Showing last saved data.</p>':''}
 ${hp.synced?'<details><summary>'+matches.length+' domains · '+missing+' unmatched</summary>'+table(['Domain','Status','Expiry','Remaining','Business'],matches.map(x=>[esc(x.domain),esc(x.status),esc(x.expiry||'—'),remaining(x.expiry),x.links.map(r=>btn(esc(r.data.name),'view:'+r.id+':1','link')).join(' ')||'Unmatched']))+'</details>':''}</div>`
}
async function hostOperation(op){
 if(preview||hostBusy||!rows||login.open)return
 hostBusy=true;hostMessage=''
 if(op!=='due')render()
 try{
 const res=await fetch('index.php?api',{method:'POST',headers:{'X-Ace':'1','Content-Type':'application/json'},body:JSON.stringify({op})})
 const out=await res.json()
 if(out.login){location.reload();return}
 if(out.error)throw Error(out.error)
 if(login.open)return; if(out.portfolio)portfolio=out.portfolio
 if(op==='hostTest')hostMessage='Connection successful · '+out.count+' domains found.'
 if(op==='sync')notify(portfolio.error||(portfolio.domains.some(x=>x.stale)?'Some domain details could not refresh. Try syncing again.':'Portfolio updated.'))
 if(portfolio.error&&op==='due')notify(portfolio.error)
 }catch(e){hostMessage=e.message||'Request failed.'}
 finally{hostBusy=false;render()}
}
function checkDaily(){
 if(!preview&&portfolio.configured&&portfolio.daily&&Date.now()-(portfolio.synced||0)>=86400000&&!login.open&&!drawer.open&&!document.hidden)hostOperation('due')
}
if(!preview)setInterval(()=>{checkDaily();if(page===11&&!document.hidden)syncSearch();if(page===12&&!document.hidden)syncGA();if(page===13&&!document.hidden)runSpeed()},3600000)

const businessPageSize=8
let businessSort='A to Z'
function businessToolbar(){
 const controls=[['site','Website'],['gsc','GSC'],['gmb','GMB']].map(([k,label])=>
 '<label>'+label+'<select data-filter="'+k+'">'+choices([...options[k],'Not recorded'],filters[k],'All')+'</select></label>').join('')
 const active=Object.values(filters).filter(Boolean).length
 return '<div class="portfolioTools"><details id="bizFilters"><summary>'+(active?active+' filters applied':'All statuses')+' ▾</summary><div>'+controls+btn('Clear filters','bizClear')+'</div></details>'+
 '<select aria-label="Sort businesses" data-business-sort>'+choices(['A to Z','Z to A','Recently updated'],businessSort,'Saved order').replace('>A to Z<','>Sort: A–Z<').replace('>Z to A<','>Sort: Z–A<')+'</select>'+
 '<details class="bizManage"><summary>Manage ▾</summary><div>'+btn('Reorder','gridOrder')+btn('Import','import')+btn('Export Excel','export')+'</div></details></div>'
}
function businessCards(list){
 return '<div class="portfolioGrid">'+list.slice((num-1)*businessPageSize,num*businessPageSize).map(({r})=>{
  const d=gbpDisplay(r),id=esc(r.id),name=esc(d.name),web=d.website||d.url,href=web&&url(web)
  const status=(key,label)=>{
   const value=d[key]||'—',tone=['Verified','Live'].includes(value)?'good':/issue|offline|not verified|suspended/i.test(value)?'bad':d[key]?'wait':''
   return '<div>'+label+'<b class="'+tone+'">'+esc(value==='Down / Issue'?'Issue':value)+'</b></div>'
  }
  const glyph=path=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+path+'"/></svg>'
  return '<section class="portfolioCard" aria-label="'+name+'"><div class="bizBrand">'+businessLogo(r)+'<details><summary aria-label="Actions for '+name+'">•••</summary><div>'+btn('Website','view:'+id+':1')+btn('GMB','view:'+id+':3')+btn('History','view:'+id+':4')+'</div></details></div>'+
  (href?'<a target="_blank" rel="noopener noreferrer" href="'+esc(href)+'">'+esc(normal('website',web))+' ↗</a>':'<span>—</span>')+
  '<div class="bizContact"><div>'+glyph('M4 3h4l2 5-3 2q2 5 7 7l2-3 5 2v4Q7 23 3 5Z')+esc(d.phone||'—')+'</div><div>'+glyph('M2 4h20v16H2Z M2 5l10 8L22 5')+esc(d.email||'—')+'</div></div>'+
  '<div class="bizStates">'+status('site','Website')+status('gsc','GSC')+status('gmb','GMB')+'</div><div class="bizButtons">'+btn('View details →','view:'+id+':0')+(account?.me.role==='viewer'?'':btn(glyph('M4 16L17 3l4 4L8 20l-5 1Z M14 6l4 4')+' Edit','bizEdit:'+id))+'</div></section>'
 }).join('')+'</div>'
}
function portfolioPages(n,max){
 let buttons=''
 for(let i=Math.max(1,num-2);i<=Math.min(max,num+2);i++)buttons+='<button data-a="bizPage:'+i+'" '+(num===i?'aria-current="page"':'')+'>'+i+'</button>'
 return '<div class="portfolioPages"><span>Showing '+(n?(num-1)*businessPageSize+1:0)+'–'+Math.min(num*businessPageSize,n)+' of '+n+' businesses</span><button aria-label="Previous" data-a="prev" '+(num===1?'disabled':'')+'>‹</button>'+buttons+'<button aria-label="Next" data-a="next" '+(num===max?'disabled':'')+'>›</button></div>'
}
const tabModules=[1,2,3,4,9,11]
function fieldAccess(k){
 if(['domainDate','provider','host','hostDate'].includes(k))return canAccess(7)
 if(k==='ga')return canAccess(12)
 if(scManaged.has(k))return canAccess(11)
 if(k.includes('_'))return canAccess(3)
 if(Object.hasOwn(groups[1][1],k))return canAccess(2)
 if(Object.hasOwn(groups[0][1],k))return canAccess(1)
 return canAccess(4)
}
function render(){
 const restricted=Array.isArray(account?.me.modules)
 const navigation=[0,1,2,13,11,12,3,4,7,...(isOwner()?[14]:[]),9,...(isOwner()?[10]:[]),6].filter(canAccess)
 if(restricted&&!navigation.includes(page)){page=navigation[0]??0;num=1;filters={};metric=-1}
 applyAppearance()
 const cardMode=page===1,choice=cardMode?businessPageSize:tableSize()
 document.body.classList.toggle('portfolio',page===1)
 $('#search').placeholder=page===1?'Search businesses...':'Search all businesses.'

 $('h1').textContent=pages[page];$('#subtitle').textContent=(preview?'Preview · Changes reset on reload · ':'')+['Your businesses at a glance','Select a company to view its details','Domains, renewals and analytics','Manage six networks per business','Review saved details manually. Changes are not published to Google.','Based on saved statuses and dates','Dashboard preferences and integrations','Renewals and certificates',null,'Saved field changes across current businesses','Manage team members and access.','Search performance and sitemap status','Website traffic and engagement from GA4','Homepage audits for mobile and desktop','MetForm leads by business'][page];
 $('nav').innerHTML=navigation.map(i=>(i===2?'<small>TRACKERS</small>':i===(isOwner()?14:9)?'<small>MANAGEMENT</small>':'')+btn(icon([0,1,2,3,4,5,6,2,8,9,1,10,10,11,10][i])+pages[i],'go:'+i,i===page?'active':'')).join('');
 $('#summary').hidden=page!==0||restricted;$('#summary').innerHTML=page||restricted?'':overview();$('#account').hidden=!preview;$('#account').textContent=preview?'Preview mode':'';
 const role=account?.me.role||(preview?'owner':'guest')
 document.body.dataset.role=role
 renderProfileMenu()
 $('#add').textContent=page===10?'+ Add user':page===7?'+ Add manual record':'+ Add Business';$('#add').hidden=[2,3,4].includes(page)||page===6||page===10||page===11||page===12||page===13||page===14||role==='viewer'||(restricted&&page!==7&&page!==1);startLeadAlerts();
 if(restricted&&page===0){
  $('#search').hidden=true;$('#focus').hidden=true;$('#focus').innerHTML=''
  $('#cards').innerHTML=''
  $('#subtitle').textContent='Your workspace'
  $('#panel').innerHTML='<section class="pad"><h2>'+Number(account.businessCount||0)+' businesses</h2><div class="tools">'+navigation.filter(Boolean).map(i=>btn(pages[i],'go:'+i)).join('')+'</div></section>'
  return
 }
 $('#cards').innerHTML=page?'':kpis();$('#focus').hidden=!!page;$('#focus').innerHTML=page?'':focusList();
 $('#search').hidden=page===14||page===4
 if(page===4){renderGBP();return}
 if(page===14){renderLeads();return}
 if(page===13){renderSpeed();return}
 if(page===12){renderGA();return}
 if(page===3){renderSocial();return}
 if(page===10&&isOwner()){$('#panel').innerHTML=usersPage();return}
 if(page===6){renderSettings();return}
 let subset=rows.filter(r=>(page===7||Object.keys(labels).map(k=>r.data[k]).join(' ').toLowerCase().includes(query))&&Object.entries(filters).every(([k,v])=>!v||(page===1&&v==='Not recorded'?!gbpDisplay(r)[k]:gbpDisplay(r)[k]===v))&&(metric<0||metrics[metric][3](gbpDisplay(r))));
 let list=page===7?subset.flatMap(domainRows).filter(x=>[x.r.data.name,x.name,x.state,x.registered,x.end].join(' ').toLowerCase().includes(query)):page===9?subset.flatMap(r=>r.log.map(entry=>({r,entry}))).sort((a,b)=>b.entry[3]-a.entry[3]):subset.map(r=>({r})),size=choice==='all'?Math.max(1,list.length):choice,max=Math.max(1,Math.ceil(list.length/size));num=Math.min(num,max);
 let heads=[['Website','GA4','GSC','GMB'],['Phone','Website','Email','Last updated'],['Website URL','Status','Technology','Domain expiry','Hosting expiry','SSL','GA4','GSC'],nets,['Current phone','Current website','Location','Status','Rating'],['Reminder','Last updated'],[],['Domain','Status','Registration Date','Expiry Date','Remaining Days'],[],['Field','Before','After','Updated','Changed by'],[],['Website','API sync','GSC','Sitemap','Report date','Clicks','Impressions','CTR','Avg. position']][page];
 activeGrid=gridLayout(heads,list);
 if(page===1&&businessSort!=='custom'){
  list.sort(({r:a},{r:b})=>businessSort==='Recently updated'?b.time-a.time:
   gridCollator.compare(a.data.name,b.data.name)*(businessSort==='Z to A'?-1:1))
 }
 let body=list.slice((num-1)*size,num*size).map(({r,text,target,level,entry,name,state,registered,end,key,synced,domainKey:reminderKey})=>{
 let d=r.data,p=k=>pill(r,k),id=r.id,copy=k=>d[k]?esc(d[k])+btn('Copy','copy:'+id+':'+k,'link'):'—';
 let cells=[
 [p('site'),p('ga'),p('gsc'),p('gmb')],
 [copy('phone'),link(d.website),copy('email'),date(r.time)],
 [link(d.url||d.website),p('site'),esc(d.tech),esc(expiry(d,'domainDate')),esc(d.hostDate),p('ssl'),p('ga'),p('gsc')],
 nets.map(n=>p(n+'_status')),
 [copy('gPhone'),link(d.gWeb),esc(d.city||d.gAddress),p('gmb'),d.rating?'★ '+esc(d.rating):'—'],
 ['<span class="pill '+level+'">'+esc(text)+'</span>',date(r.time)],[],[esc(name||'-'),esc(state||'-'),esc(registered||'-'),esc(end||'-'),remaining(end)],[],entry?historyCells(entry):[],[],page===11?[link(d.url||d.website),esc(scResult(r)),p('gsc'),p('scMap'),esc(d.scDate||'—'),esc(d.scClicks||'—'),esc(d.scViews||'—'),searchCtr(d)==null?'—':searchCtr(d).toFixed(2)+'%',esc(d.scPosition||'—')]:[]][page];
 return [page===9?'<strong class="activityCompany">'+esc(d.name)+'</strong>':'<span class="tableLogo" role="img" aria-label="'+esc(d.name)+'" title="'+esc(d.name)+'">'+businessLogo(r)+'</span>',...cells,(page===7||reminderKey)?btn(synced||account?.me.role==='viewer'?'View Details':'Edit','domain:'+id+':'+(reminderKey||key),'link'):btn(page===1||([2,3,4].includes(page)&&account?.me.role!=='viewer')?'Edit':'View','view:'+id+':'+(target??({7:1,9:4,11:5}[page]??Math.max(0,page-1))),'link')+(page===1?btn('Delete','delete:'+id,'link'):'')]
 });
 $('#panel').innerHTML=(page===11?scPanel():'')+(page===1?businessToolbar():'<div class=tools><h2>'+(page?pages[page]:'Business overview')+' <span class=muted>('+list.length+')</span></h2>' + (metric>=0||Object.values(filters).some(Boolean)?btn('Clear filters ×','clear','link'):'') +(page===7&&isOwner()&&portfolio.configured&&!hostBusy?btn('Sync now','hp:sync'):'')+btn('Reorder','gridOrder')+btn('Filters','filters')+(page===11?'':btn('Import','import'))+btn('Export Excel','export')+'</div><div id=filters class="fields pad" style="display:none">'+Object.keys(options).filter(fieldAccess).map(k=>'<label>'+esc(k.includes('_')?k.split('_')[0]:labels[k])+'<select data-filter="'+k+'">'+choices(options[k],filters[k],'All')+'</select></label>').join('')+btn('Clear filters','clear')+'</div>')+(body.length?(page===1?businessCards(list):gridTable(activeGrid,body)):'<div class=empty>'+(rows.length?'No matching records':'Add your first business to start tracking.')+'</div>')+(cardMode?portfolioPages(list.length,max):tablePager(list.length,size,max,choice,'main',num,tableUnit()))

 if(page===1){
  if(restricted){
   for(const el of document.querySelectorAll('.bizBrand [data-a^="view:"]'))if(!canAccess(tabModules[+el.dataset.a.split(':')[2]]))el.remove()
   for(const menu of document.querySelectorAll('.bizBrand details'))if(!menu.querySelector('button'))menu.remove()
  }
  $('h1').insertAdjacentHTML('beforeend','<span>'+rows.length+'</span>')
 }
}
function searchCtr(d){
 return d.scClicks && Number(d.scViews)>0 ? 100*Number(d.scClicks)/Number(d.scViews) : null
}
function field(k){
 if(!fieldAccess(k))return ''
 if(apiManaged(k))return '<div><small>'+esc(labels[k])+'</small><p>'+esc(draft.data[k]||'—')+'</p></div>'
 let v=esc(draft.data[k]),type=k.endsWith('Date')?'date':/email/i.test(k)?'email':/phone|whatsapp/i.test(k)?'tel':['rating','reviews'].includes(k)?'number':'text',
 control=options[k]?'<select>'+choices(options[k],draft.data[k],'Not recorded')+'</select>':/notes|pending|internal|hours|areas/i.test(k)?'<textarea rows=3>'+v+'</textarea>':'<input type="'+type+'" value="'+v+'" '+(k==='rating'?'min=0 max=5 step=0.1':['reviews'].includes(k)?'min=0 step=1':'')+'>';
 return '<label>'+esc(labels[k])+(k==='name'?' *':'')+control.replace(/^<(\w+)/,'<$1 data-field="'+k+'"')+'</label>'
}
function compare(){
 let d=draft.data;
 $('#comparison').innerHTML=table(['Field','Original','Google listing'],pairs.map(([a,b,label])=>[label,...[a,b].map(k=>'<div class="'+(diff(d,a,b)?'flag':'')+'">'+esc(d[k]||'—')+'</div>')]));
 const live=$('#gbpComparison');if(live)live.innerHTML=gbpComparison(draft);
 for(let [a,b] of pairs)drawer.querySelector('[data-field="'+b+'"]').classList.toggle('flag',diff(d,a,b))
}
function historyTable(log){return log.length?table(['Field','Previous value','Current value','Updated on'],log.map(([k,a,b,t])=>[esc((k.includes('_')?k.split('_')[0]+' · ':'')+(domainLabel(k))),esc(a||'—'),esc(b||'—'),date(t)])):'<p>No changes recorded.</p>'}
function trackerScope(){
 if(!draft)return null
 if(page===9)return {tab:4,keys:[]}
 if(page===5&&tab===6)return {tab:6,keys:['host','hostDate']}
 if(page===2||(page===5&&tab===1))return {tab:1,keys:['url','site','tech','ssl','sslDate','backupDate','webDate','webNotes']}
 if(page===3||(page===5&&tab===2))return {tab:2,keys:nets.flatMap(n=>Object.keys(groups.find(([title])=>title===n)[1]))}
 if(page===4||(page===5&&tab===3))return {tab:3,keys:[7,8,9].flatMap(i=>Object.keys(groups[i][1])).concat('ack')}
 return null
}
function show(){
 if(!canAccess(tabModules[tab])&&tab!==6)return
 const scope=trackerScope()
 if(scope)tab=scope.tab
 if([2,3,4].includes(page)&&!scope)return
 const viewer=account?.me.role==='viewer'
 let d=draft.data,group=i=>'<h3>'+groups[i][0]+'</h3><div class=fields>'+Object.keys(groups[i][1]).filter(k=>!scope||scope.keys.includes(k)).map(field).join('')+'</div>';
 const socialFields=()=>nets.map((n,i)=>'<details '+(!i?'open':'')+'><summary>'+n+' · '+esc(d[n+'_status']||'Not recorded')+'</summary>'+group(groups.findIndex(([title])=>title===n))+link(d[n+'_url'])+'</details>').join('')
 const gmbFields=()=>gbpDetails(draft)+'<details open><summary>Compare Contact Details</summary><p>These are your saved records. Edits here do not publish changes to Google.</p><div id=comparison></div></details>'+btn('Copy Google contact','contact','link')+link(d.maps)+' '+link(d.gWeb)+' '+link(d.booking)+group(7)+group(8)+'<h3>Contact details change history</h3>'+historyTable(draft.log.filter(x=>contacts.includes(x[0])))+(!viewer&&changed(draft)?btn('Mark changes reviewed','ack'):'')+group(9)
 if(scope){
  const readOnly=viewer||scope.tab===4
  const body=tab===6?'<h3>Hosting details</h3><div class=fields>'+scope.keys.map(field).join('')+'</div>':scope.tab===1?group(1)+link(d.url)
   :scope.tab===2?'<h3>Social media profiles</h3>'+socialFields()
   :scope.tab===3?gmbFields()
   :'<h3>Change history</h3>'+historyTable(draft.log)
  drawer.innerHTML='<header>'+businessLogo(draft)+'<h2>'+esc(d.name)+'</h2><span></span>'+btn('&times;','close')+'</header>'+
   '<div class="pad">'+body+'</div><div class="row bottom"><span></span>'+
   (readOnly?btn('Close','close'):btn('Cancel','close')+btn('Save changes','save','blue'))+'</div>'
  if(readOnly)drawer.querySelectorAll('[data-field]').forEach(x=>x.disabled=true)
  if(!drawer.open)drawer.showModal()
  drawer.scrollTop=0
  if(scope.tab===3)compare()
  return
 }
 if(tab===5){
  const report='<a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer">Open Google Search Console ↗</a><p>Google Search Console updates these values during sync.</p><div class=fields>'+field('gsc')+'<div><small>CTR</small><p>'+(searchCtr(d)==null?'—':searchCtr(d).toFixed(2)+'%')+'</p></div></div>'+group(10)
  const back=page===11||page===5?'':btn('Back to business','tab:0')
  drawer.innerHTML='<header>'+businessLogo(draft)+'<h2>'+esc(d.name||'Search Console')+'</h2><span></span>'+btn('&times;','close')+'</header><div class="pad">'+report+'</div><div class="row bottom">'+back+'<span></span>'+btn('Close','close','blue')+'</div>'
  if(!drawer.open)drawer.showModal()
  drawer.scrollTop=0
  return
 }
 drawer.innerHTML='<header>'+(draft.rev?businessLogo(draft):'')+'<h2>'+esc(draft.rev?d.name:'Add Business')+'</h2><span></span>'+btn('✕','close')+'</header>'+(scope?'':'<div class=tabs>'+['Business','Website','Social media','GMB','History','Search Console'].map((s,i)=>canAccess(tabModules[i])?btn(s,'tab:'+i,i===tab?'blue':''):'').join('')+'</div>')+'<div class=pad><p>'+(draft.rev?'Updated '+date(draft.time):'Start with a business name.')+'</p>'+
 [logoControls()+group(0)+link(d.website)+btn('Copy contact details','contact','link'),(matched(d)?'<p>Hostinger expiry · '+esc(matched(d).expiry||'Unavailable')+' · Manual date below</p>':'')+group(1)+link(d.url),
 socialFields(),
 gmbFields(),
 '<h3>Change history</h3>'+historyTable(draft.log)][tab]+'</div><div class="row bottom">'+(draft.rev&&!scope&&!viewer?btn('Delete','delete:'+draft.id,'red'):'')+'<span></span>'+(viewer?btn('Close','close'):btn('Cancel','close')+btn('Save changes','save','blue'))+'</div>';
 if(account?.me.role==='viewer')drawer.querySelectorAll('[data-field]').forEach(x=>x.disabled=true);
 if(!drawer.open)drawer.showModal();drawer.scrollTop=0;if(tab===3)compare()
}
function valid(d,keys){
 if(!d.name.trim())throw Error('Enter the business name on the Business tab.');

 for(let [k,v] of Object.entries(d)){
 if((keys&&!keys.includes(k))||scManaged.has(k)||['task','dueDate','stage'].includes(k))continue;
 if(!v)continue;
 if((options[k]&&!options[k].includes(v))||(k.endsWith('Date')&&(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))||(/url|website|gWeb|maps|booking/i.test(k)&&(!url(v)||/^(?!https?:)[a-z]+:/i.test(v)))||(k==='rating'&&!(+v>=0&&+v<=5))||(k==='reviews'&&!/^\d+$/.test(v)))throw Error('Check '+labels[k]+' for '+d.name)
 }}
function go(i){if(!canAccess(+i))return;page=Number(i)===5?0:Number(i);num=1;metric=-1;filters={};if(innerWidth<=1050)document.body.classList.remove('fold');render();if(i===11)syncSearch();if(i===12)syncGA();}
async function copy(v){try{await navigator.clipboard.writeText(v);notify('Copied')}catch{prompt('Copy details',v)}}
document.onclick=async e=>{
 document.querySelectorAll('.portfolio #panel details[open]').forEach(el=>{if(!el.contains(e.target))el.open=false})
 let act=e.target.closest('[data-a]')?.dataset.a;if(!act)return;
 let [op,id,k]=act.split(':'),r=rows.find(x=>x.id===id);
 switch(op){
 case 'scReview':scFilter=id;render();break;
 case 'gaReset':gaPick.filter='all';gaPick.company='';$('#search').value=query='';render();break;
 case 'gaFilter':gaPick.filter=id;gaPick.company='';render();break;
 case 'gaCompany':gaPick.company=id;gaPick.filter='all';render();break;
 case 'speedCheck':runSpeed(id);break;
 case 'gaSync':await syncGA(true);break;
 case 'gbpTracking':{
  const enabled=!gbpConfig.enabled
  if(enabled&&!confirm('Enable automatic Google Business Profile checks for this workspace? A saved connection will be reused.'))break
  try{
   const result=await accountRequest('gbpTracking',{enabled})
   resetGBP()
   gbpConfig=result.gbp
   num=1;render()
   if(enabled&&gbpConfig.configured)await syncGBP()
  }catch(e){notify(e.message)}
  break
 }
 case 'gbpSync':await syncGBP(true);break;
 case 'audit':if(canAccess(4))openAudit(r);break;
 case 'gbpFilter':gbpFilter=id;num=1;render();break;
 case 'gbpConnect':
  if(!confirm('Google requires Business Profile management permission. This tracker only reads profiles. Matched business details will be visible to workspace members. Continue?'))break
 case 'gaConnect':
 case 'scConnect':
  if(!isOwner()||preview||scBusy)break;
  try{
   const {url}=await accountRequest(op==='gbpConnect'?'gbpOAuthStart':op==='gaConnect'?'gaOAuthStart':'scOAuthStart')
   if(new URL(url).origin!=='https://accounts.google.com')throw Error('Invalid Google address.')
   location.assign(url)
  }catch(e){notify(e.message)}
  break;
 case 'scSync':await syncSearch(true);break;
 case 'gridOrder':if(page===1)businessSort='custom';reorderGrid();break;
 case 'bizPage':num=+id;render();break;
 case 'bizEdit':draft=structuredClone(r);tab=0;show();drawer.querySelector('[data-field="name"]')?.focus();break;
 case 'bizClear':query='';$('#search').value='';go(1);break;
 case 'gridSort':if(page===1)businessSort='custom';changeSort(+id);break;
 case 'auth':authEmail=login.querySelector('[name=email]')?.value||authEmail;signForm(id);break;
 case 'myProfile':{
  if(!isOwner())break
  const i=account.members.findIndex(u=>u.email===account.me.email)
  if(i>=0)editUser(i)
  else go(10)
  break
 }
 case 'editUser':editUser(+id);break;
 case 'notice':messageForm(+id);break;
 case 'toggle':{
 const u=account.members[+id];if(!confirm((+u.enabled?'Disable ':'Enable ')+u.email+'?'))break
 try{await accountRequest('toggleUser',{email:u.email,enabled:!+u.enabled});if(await api())render()}catch(err){notify(err.message)}break}

 case 'socialEdit':if(canAccess(3))editSocial(r,k);break;
 case 'socialCopy':copy(socialURL(r.data[k+'_url'],k));break;
 case 'socialReset':$('#search').value=query='';go(3);break;
 case 'domain':if(canAccess(7))domainForm(r,k);break;
 case 'hp':await hostOperation(id);break;
 case 'go':if(+id===6&&page===10&&isOwner()&&!account.mail){reportOwner=account.me.email;settingsTab='Email & SMTP'}go(+id);break;
 case 'logout':await api('logout');break;
 case 'status':filters={site:options.site[+id]};metric=-1;num=1;render();break;
 case 'metric':filters={};metric=metric===+id?-1:+id;num=1;render();break;
 case 'filters':let f=$('#filters');f.style.display=f.style.display==='none'?'grid':'none';break;
 case 'clear':go(page);break;
 case 'prev':num=Math.max(1,num-1);render();break;
 case 'next':num++;render();break;
 case 'view':if(page===5&&+k===12){gaPick.company=id;gaPick.filter='all';go(12);break}if(page===7||(page===5&&+k===7)){domainForm(r,'primary');break}draft=structuredClone(r);tab=+k;show();break;
 case 'tab':if(trackerScope())break;tab=+id;show();break;
 case 'close':drawer.close();break;
 case 'copy':copy(r.data[k]);break;
 case 'contact':copy((tab===3?['gName',...contacts]:['name','phone','email','website','address']).map(x=>draft.data[x]).filter(Boolean).join('\n'));break;
 case 'ack':draft.data.ack=String(Math.max(...draft.log.map(x=>x[3])));e.target.textContent='Reviewed · Save changes';break;
 case 'delete':if([2,3,4,5,7,9,11,12,13,14].includes(page))break;if(confirm('Delete '+r.data.name+' and its full history permanently?'))save([drawer.open?draft:r],'delete');break;
 case 'chooseLogo':if(!draft.processingLogo)$('#logoFile').click();break;
 case 'removeLogo':if(!draft.processingLogo){draft.logo='';draft.logoChanged=true;refreshLogo()}break;
 case 'save':if(draft.processingLogo||busy){notify('Please wait for the current operation.');break}try{
  const scope=trackerScope()
  if(scope){
   const original=rows.find(row=>row.id===draft.id)
   if(!original||original.rev!==draft.rev)throw Error('Record changed. Reopen the tracker.')
   const next=structuredClone(original)
   for(const key of scope.keys)if(Object.hasOwn(draft.data,key))next.data[key]=draft.data[key]
   valid(next.data,scope.keys)
   save([next])
  }else{valid(draft.data);save([draft])}
 }catch(err){notify(err.message)}break;
 case 'export':try{await exportSection()}catch(err){notify(err.message)}break;
 case 'import':$('#file').click();break;
 }}
drawer.oninput=e=>{let k=e.target.dataset.field;if(k){draft.data[k]=e.target.value;if(tab===3)compare()}};
document.onchange=e=>{
 let {id,key,filter,pref:p}=e.target.dataset,v=e.target.value;
 if(e.target.dataset.social){filters[e.target.dataset.social]=e.target.type==='checkbox'?e.target.checked:v;num=1;render();return}
 if(e.target.dataset.ga){gaPick[e.target.dataset.ga]=v;if(e.target.dataset.ga==='company')gaPick.filter='all';render();return}
 if(e.target.dataset.sc){scPick[e.target.dataset.sc]=v;render();return}
 if(id&&!apiManaged(key)){let r=structuredClone(rows.find(x=>x.id===id));r.data[key]=v;if(key.endsWith('_status'))r.data[key.split('_')[0]+'_Date']=today();if(['ga','site','ssl'].includes(key))r.data.webDate=today();render();save([r])}
 if(e.target.hasAttribute('data-business-sort')){businessSort=v||'custom';num=1;render();return}
 if(filter){filters[filter]=v;num=1;render();if(page!==1)$('#filters').style.display='grid'}
 if(p){pref[p]=+v;localStorage.setItem('acePref',JSON.stringify(pref))}
};
$('#file').onchange=async e=>{try{let items=await importBook(e.target.files[0]);if(confirm(items.auditOnly?'Update '+items.length+' GMB profiles in AceWebPro? Blank cells keep saved values. No changes will be sent to Google.':items.socialOnly?'Update '+items.length+' businesses from this workbook? Non-empty social tracker cells replace matching values.': 'Import '+items.length+' businesses, replacing fields on '+items.filter(r=>r.rev).length+' existing records?'))await save(items)}catch(err){notify(err.message)}finally{e.target.value=''}};
$('#menu').onclick=()=>document.body.classList.toggle('fold');
$('#search').oninput=e=>{query=e.target.value.trim().toLowerCase();num=1;if(page===6||page===10)go(0);else render()};
$('#add').onclick=()=>{if(page===10)return addTeamUser();if([2,3,4].includes(page))return;if(page===7)return domainForm();draft=newRow();tab=0;show()};
login.oncancel=e=>e.preventDefault();
if(preview){document.body.classList.remove("locked");rows=window.samples.map(data=>({...newRow(),rev:1,data:{...defaults(),...data}}));render()}else api().then(ok=>{
 if(!ok)return
 const gbpResult=location.hash.match(/^#gbp-(connected|cancelled|failed|disabled|quota|forbidden|permission|unavailable|refresh|storage|exchange|session)$/)?.[1]
 if(gbpResult){
  history.replaceState(null,'',location.pathname)
  page=4;render()
  if(gbpResult==='connected'&&gbpConfig.configured)syncGBP(true)
  else {
   gbpError=({
    disabled:'Enable the My Business Account Management API in the OAuth project, then reconnect.',
    quota:'Google rate limit reached (429). Check the Account Management API quota. If it is zero, request Business Profile API access.',
    forbidden:'Google denied account listing (403). Check project approval, API access and account restrictions.',
    permission:'Google did not grant Business Profile access. Reconnect and allow the requested permission.',
    session:'The sign-in session expired or changed. Start again from GMB Tracker in the same browser.',
    storage:'The server could not save the connection. Check write access to the private config folder.',
    refresh:'Google did not return a refresh token. Reconnect and grant offline access.',
    exchange:'Google authorization exchange failed. Check the OAuth web client and redirect URI.',
    unavailable:'Could not reach the Google account listing service. Retry later.',
    cancelled:'Google authorization was cancelled.'
   })[gbpResult]||'The dashboard could not complete the Google callback. Check the server response.'
   notify(gbpError)
   render()
  }
  return
 }
 const gaResult=location.hash.match(/^#analytics-(connected|cancelled|failed)$/)?.[1]
 if(gaResult){
  history.replaceState(null,'',location.pathname)
  page=12;render()
  if(gaResult==='connected'&&gaStatus.configured)syncGA(true)
  else notify(gaResult==='cancelled'?'Analytics connection cancelled.':'Analytics connection failed. Check API access and retry.')
  return
 }
 const result=location.hash.match(/^#search-console-(connected|cancelled|failed)$/)?.[1]
 if(!result){render();return syncGBP()}
 history.replaceState(null,'',location.pathname)
 page=11;render()
 if(result==='connected'&&scStatus.oauth)syncSearch(true)
 else notify(result==='cancelled'?'Google connection cancelled.':'Connection failed. Sign in again and retry.')
}).catch(()=>{
 const loading=$('#starting')
 loading.innerHTML='Unable to open your workspace. <button type="button">Try again</button>'
 loading.querySelector('button').onclick=()=>location.reload()
});


function countMetric(j){return rows.reduce((n,r)=>n+Number(metrics[j][3](gbpDisplay(r))),0)}
function kpis(){
 return [0,1,6,3].map((j,i)=>{
 const n=countMetric(j), color=['#3878ed','#0aae91','#8960df','#ed9040'][i], pct=Math.round(n*100/(rows.length||1))
 return btn(`<div><span class="ico">${icon(metrics[j][1])}</span>${['Businesses','Live websites','GA4 connected','GMB verified'][i]}</div><div><b>${n}</b><span class="tag">${i?pct+'%':'Portfolio'}</span></div><div class="meter"><span style="width:${pct}%"></span></div>`,'metric:'+j,'card '+(metric===j?'selected':'')).replace('<button','<button style="--accent:'+color+'"')
 }).join('')
}
function overview(){
 const total=rows.length, colors=['#3779ed','#9267e8','#f5b640','#f16a79','#8092ac','#cdd7e6']
 let offset=0, arcs='',keys=''
 ;[...options.site,''].forEach((s,i)=>{
 const n=rows.filter(r=>r.data.site===s).length
 if(i>3&&!n)return
 const width=n*100/(total||1)
 if(n)arcs+=`<circle cx="60" cy="60" r="51" pathLength="100" stroke="${colors[i]}" stroke-dasharray="${Math.max(.05,width-(width===100?0:Math.min(1,width*.1)))} 100" stroke-dashoffset="-${offset}"/>`
 offset+=width
 keys+=`<button ${s?'data-a="status:'+i+'"':'disabled'}><em style="background:${colors[i]}"></em>${s||'Unrecorded'}<b>${n}</b></button>`
 })
 const scale=Math.max(4,Math.ceil(total/4)*4)
 const bars=[['Website',1],['Analytics',6],['Search Console',7],['Google Business',3]].map(([title,j])=>{
 const n=countMetric(j)
 return `<button data-a="metric:${j}" aria-label="${title}, ${n} complete, ${total-n} remaining"><span style="height:${100*n/scale}%"><b>${n}</b></span><span style="height:${100*(total-n)/scale}%"><b>${total-n}</b></span><label>${title}</label></button>`
 }).join('')
 return `<div><div class="chartTitle"><h2>Website status</h2>${btn('View tracker &rarr;','go:2','link')}</div><div class="donuts"><div class="ring"><svg viewBox="0 0 120 120" fill="none" stroke-width="13"><circle cx="60" cy="60" r="51" stroke="#eef2f9"/>${arcs}</svg><div><b>${Math.round(100*countMetric(1)/(total||1))}%</b><p>Live</p></div></div><div class="keys">${keys}</div></div></div><div><div class="chartTitle"><h2>Setup progress</h2><div class="key"><em></em>Complete <em></em>Remaining</div></div><div class="plot">${[4,3,2,1,0].map(i=>'<div style="bottom:'+i*25+'%">'+i*scale/4+'</div>').join('')}${bars}</div></div>`
}
function focusList(){
 let issues=rows.filter(r=>issue(r.data)).sort((a,b)=>Number(b.data.site==='Down / Issue')-Number(a.data.site==='Down / Issue'))
 return '<h2>Needs attention</h2>'+ (issues.slice(0,6).map(({data:d,id})=>{
 const down=d.site==='Down / Issue'
 return btn('<span class="ico '+(down?'red':'amber')+'">'+icon(down?7:9)+'</span><div><b>'+esc(d.name)+'</b><p>'+esc(down?'Check website availability':d.site==='Under Review'?'Review website':'Check hosting or SSL')+'</p></div>','view:'+id+':1','todo')
 }).join('')||'<p>No outstanding website issues.</p>')+btn('View websites &rarr;','go:2','link')
}
function businessLogo(r){
 const name=r.data.name||''
 return r.logo?'<img class="logo companyMark" alt="" src="data:image/png;base64,'+esc(r.logo)+'">':'<b class="logo '+['purple','green','amber','grey'][name.length%4]+'">'+esc(name.slice(0,2).toUpperCase()||'+')+'</b>'
}
function logoControls(){
 const view=account?.me.role==='viewer'
 return '<div class="companyUpload">'+businessLogo(draft)+'<div><b>Company logo</b>'+(view?'':'<p>PNG, JPG or WebP up to 5 MB</p><input id="logoFile" type="file" accept="image/png,image/jpeg,image/webp" hidden><div>'+btn(draft.logo?'Replace logo':'Upload logo','chooseLogo')+(draft.logo?btn('Remove','removeLogo','link'):'')+'</div>')+'</div></div>'
}
function refreshLogo(){
 const box=drawer.querySelector('.companyUpload')
 if(box)box.outerHTML=logoControls(); const mark=drawer.querySelector('header .logo');if(mark)mark.outerHTML=businessLogo(draft)
}
async function readLogo(file){
 if(!file||!draft||account?.me.role==='viewer')return
 const row=draft
 if(row.processingLogo)return
 row.processingLogo=true
 let bitmap
 try{
  if(file.size>5242880||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error()
  bitmap=await createImageBitmap(file)
  if(!bitmap.width||!bitmap.height)throw Error()
  const size=150,scale=Math.min(size/bitmap.width,size/bitmap.height)
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(bitmap.width*scale))
  canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  const ctx=canvas.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  if(draft!==row||!drawer.open)return
  row.logo=canvas.toDataURL('image/png').split(',')[1]
  row.logoChanged=true
  refreshLogo()
 }catch{notify('Choose a readable PNG, JPG or WebP file up to 5 MB.')}
 finally{bitmap?.close();delete row.processingLogo}
}
drawer.addEventListener('change',e=>{
 if(e.target.id==='logoFile'){const file=e.target.files[0];e.target.value='';readLogo(file)}
})
