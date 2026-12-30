const domainKey=k=>/^extraDomain[a-f0-9]{32}$/.test(k)
function domainAge(start,now=today()){
 if(!start||start>now||!Number.isFinite(Date.parse(start)))return 'Unavailable'
 const [y,m,d]=start.split('-').map(Number),[yy,mm,dd]=now.split('-').map(Number)
 const months=(yy-y)*12+mm-m-Number(dd<d)
 if(months<1){
  const days=Math.round((Date.parse(now)-Date.parse(start))/86400000)
  return days===1?'1 day':days+' days'
 }
 return [[Math.floor(months/12),'year'],[months%12,'month']].filter(([n])=>n).map(([n,u])=>n+' '+u+(n===1?'':'s')).join(' ')
}
function domainMeta(d,key){
 try{return JSON.parse(d['domainMeta_'+key]||'{}')||{}}catch{return {}}
}
function domainLabel(k){
 if(k==='gAudit')return 'Profile checklist'
 if(k==='gCheckedBy')return 'Profile reviewer'
 if(k==='gReviewStamp')return 'Profile review'
 if(k.startsWith('proposed_'))return 'Correct '+(labels[k.slice(9)]||k.slice(9))
 if(k.startsWith('domainMeta_'))return 'Domain details'
 if(domainKey(k))return 'Additional domain'
 return ({domainStatus:'Domain status',manualDomain:'Domain name',companyLogo:'Company logo'})[k]||labels[k]||k
}
function domainRows(r){
 const d=r.data
 const records=[{r,key:'primary',name:businessDomain(d),status:d.domainStatus,date:d.domainDate}]
 for(const [key,value] of Object.entries(d)){
  if(!domainKey(key)||!value)continue
  const [name,status,date]=value.split(' | ')
  records.push({r,key,name,status,date})
 }
 for(const item of records){
  item.synced=portfolio.domains.find(x=>x.domain===item.name)
  item.meta=item.synced?(item.synced.details||{}):domainMeta(d,item.key)
  item.registered=item.meta.registered||''
  item.end=item.synced?.expiry||item.date||''
  item.state=item.synced?.status||item.status||''
 }
 return records
}
function domainInput(value){
 const raw=value.trim()
 if(!/^(?:https?:\/\/)?[^\s\/?#@:]+\/?$/i.test(raw))return ''
 const host=businessDomain({url:raw})
 if(host.length>253||!host.includes('.')||/^\d+$/.test(host.split('.').pop()))return ''
 return host.split('.').every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))?host:''
}
function domainForm(row,key){
 const current=row&&domainRows(row).find(x=>x.key===key)
 const view=!!current?.synced||account?.me.role==='viewer'
 if(!current&&view)return
 const meta=current?.meta||{},apiDomain=current?.synced
 const flag=v=>v===true?'Yes':v===false?'No':''
 const fields=[['domainId','Domain ID'],['servers','Nameservers'],['locked','Domain locked',['Yes','No']],
  ['privacy','WHOIS privacy enabled',['Yes','No']],['verification','Verification status']]
 const values=apiDomain?{domainId:apiDomain.id,servers:meta.servers,locked:flag(meta.locked),privacy:flag(meta.privacy),
  verification:apiDomain.verification?'Pending - '+apiDomain.verification.replaceAll('_',' '):meta.verification}:meta
 const facts=fields.map(([key,label,opts])=>{
  const value=values[key]||''
  return '<label>'+label+(view?'<span>'+esc(value||'Unavailable')+'</span>':opts?'<select name="'+key+'">'+choices(opts,value,'Not recorded')+'</select>':'<input name="'+key+'" maxlength="500" value="'+esc(value)+'">')+'</label>'
 }).join('')
 const dlg=document.createElement('dialog')
 dlg.id='domainEntry'
 dlg.setAttribute('aria-labelledby','domainTitle')
 const companies=rows.slice().sort((a,b)=>gridCollator.compare(a.data.name,b.data.name))
 const statuses=['Active','Pending','Expired','Suspended','Transferred','Cancelled']
 if(current?.state&&!statuses.includes(current.state))statuses.push(current.state)
 dlg.innerHTML=`<form>
 <h2 id="domainTitle">${view?'Domain details':current?'Edit domain':'Add manual record'}</h2>
 <label>Company<select name="company" required ${current?'disabled':''}>
 ${rows.length?'<option value="">Select company</option>':''}
 <option value="new">+ Create new company</option>
 ${companies.map(x=>'<option value="'+esc(x.id)+'" '+(row?.id===x.id?'selected':'')+'>'+esc(x.data.name)+'</option>').join('')}</select></label>
 <label>New company name<input name="newCompany" maxlength="150"></label>
 <label>Domain<input name="domain" placeholder="example.com" required maxlength="265" value="${esc(current?.name)}"></label>
 <label>Domain status<select name="status">${choices(statuses,current?.state,'Not recorded')}</select></label>
 <label>Registration Date<input type="date" name="registered" max="${today()}" value="${esc(current?.registered)}"></label>
 <label>Domain expiry<input type="date" name="expiry" value="${esc(current?.end)}"></label>
 <div class="domainFacts">
 <label>Data source<span class="sourceName"></span></label>
 <label>Domain age<span class="domainAge"></span></label>
 ${facts}
 <label>Last updated<span>${esc(meta.updated||'Unavailable')}</span></label>
 </div>
 <p class="domainHint"></p><p role="alert"></p>
 <div class="row"><button type="button">${view?'Close':'Cancel'}</button>${view?'':'<button class="blue">Save record</button>'}</div></form>`
 document.body.append(dlg)
 dlg.onclose=()=>dlg.remove()
 const form=dlg.querySelector('form'),f=form.elements
 let previousSync=current?.synced,manualValues
 const update=()=>{
  const create=f.company.value==='new'
  f.newCompany.parentElement.style.display=create?'block':'none'
  f.newCompany.required=create
  const sync=current?.synced||portfolio.domains.find(x=>x.domain===domainInput(f.domain.value))
  if(!view&&sync!==previousSync){
   if(sync){
    manualValues??=[f.status.value,f.expiry.value,f.registered.value]
    f.registered.value=sync.details?.registered||''
    if(sync.status&&!Array.from(f.status.options).some(o=>o.value===sync.status))f.status.add(new Option(sync.status,sync.status))
    f.status.value=sync.status||''
    f.expiry.value=sync.expiry||''
   }else if(manualValues){
    [f.status.value,f.expiry.value,f.registered.value]=manualValues
    manualValues=null
   }
   f.status.disabled=f.expiry.disabled=f.registered.disabled=!!sync
   for(const [k] of fields)f[k].parentElement.hidden=!!sync
   previousSync=sync
  }
  dlg.querySelector('.sourceName').textContent=sync?'Hostinger API':'Manual'
  dlg.querySelector('.domainAge').textContent=domainAge(f.registered.value)
  dlg.querySelector('.domainHint').textContent=sync?
   (sync.stale?'Details may be outdated or unavailable. Retry Sync now.':!sync.details?'Run Sync now to load full details.':'Synced details are read-only.'):
   'Remaining days are calculated from the expiry date.'
 }
 form.oninput=update
 form.querySelector('button').onclick=()=>dlg.close()
 if(view)form.querySelectorAll('input,select').forEach(el=>el.disabled=true)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(view||busy)return
  const error=dlg.querySelector('[role=alert]')
  const name=domainInput(f.domain.value),company=f.newCompany.value.trim()
  const create=f.company.value==='new'
  const source=row||companies.find(x=>x.id===f.company.value)
  if(current&&portfolio.domains.some(x=>x.domain===current.name)){error.textContent='This domain is now synced. Reopen its details.';return}
  if(!name){error.textContent='Enter a domain such as example.com without a path.';return}
  if(create&&(!company||rows.some(x=>x.data.name.trim().toLowerCase()===company.toLowerCase()))){
   error.textContent='Enter a new company name or select the existing company.';return
  }
  if(!create&&!source)return
  const synced=portfolio.domains.some(x=>x.domain===name)
  const status=synced?'':f.status.value,expiry=synced?'':f.expiry.value
  const record=create?newRow():structuredClone(source),d=record.data
  if(create)d.name=company
  const existing=domainRows(record)
  if(existing.some(x=>x.name===name&&x.key!==key)){
   error.textContent='This company already has this domain. Edit its existing row.';return
  }
  const primary=key==='primary'||(!current&&!existing[0].name)
  const field=primary?'primary':current?.key||'extraDomain'+crypto.randomUUID().replaceAll('-','')
  const metaKey='domainMeta_'+field
  if(synced)delete d[metaKey]
  else d[metaKey]=JSON.stringify({registered:f.registered.value,updated:today(),
   ...Object.fromEntries(fields.map(([k])=>[k,f[k].value.trim()]))})
  if(primary){
   if(create)d.website='https://'+name
   if(businessDomain(d)!==name)d.manualDomain=name
   d.domainStatus=status
   d.domainDate=expiry
  }else{
   d[field]=[name,status,expiry].join(' | ')
  }
  busy=true
  const submit=form.querySelector('.blue')
  submit.disabled=true
  try{
   if(await api('save',[record])){
    dlg.close();query='';$('#search').value='';go(7);notify('Domain saved')
   }else dlg.close()
  }catch(err){error.textContent=err.message}
  finally{busy=false;submit.disabled=false}
 }
 update();dlg.showModal()
}
