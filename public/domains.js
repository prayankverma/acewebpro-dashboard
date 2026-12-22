const domainKey=k=>/^extraDomain[a-f0-9]{32}$/.test(k)
function domainLabel(k){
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
 const view=account?.me.role==='viewer'
 if(!current&&view)return
 const dlg=document.createElement('dialog')
 dlg.id='domainEntry'
 dlg.setAttribute('aria-labelledby','domainTitle')
 const companies=rows.slice().sort((a,b)=>gridCollator.compare(a.data.name,b.data.name))
 const statuses=['Active','Pending','Expired','Suspended','Transferred','Cancelled']
 dlg.innerHTML=`<form>
 <h2 id="domainTitle">${view?'Domain details':current?'Edit domain':'Add manual record'}</h2>
 <label>Company<select name="company" required ${current?'disabled':''}>
 ${rows.length?'<option value="">Select company</option>':''}
 <option value="new">+ Create new company</option>
 ${companies.map(x=>'<option value="'+esc(x.id)+'" '+(row?.id===x.id?'selected':'')+'>'+esc(x.data.name)+'</option>').join('')}</select></label>
 <label>New company name<input name="newCompany" maxlength="150"></label>
 <label>Domain<input name="domain" placeholder="example.com" required maxlength="265" value="${esc(current?.name)}"></label>
 <label>Domain status<select name="status">${choices(statuses,current?.status,'Not recorded')}</select></label>
 <label>Domain expiry<input type="date" name="expiry" value="${esc(current?.date)}"></label>
 <p class="domainHint"></p><p role="alert"></p>
 <div class="row"><button type="button">${view?'Close':'Cancel'}</button>${view?'':'<button class="blue">Save record</button>'}</div></form>`
 document.body.append(dlg)
 dlg.onclose=()=>dlg.remove()
 const form=dlg.querySelector('form'),f=form.elements
 const update=()=>{
  const create=f.company.value==='new'
  f.newCompany.parentElement.style.display=create?'block':'none'
  f.newCompany.required=create
  const sync=portfolio.domains.find(x=>x.domain===domainInput(f.domain.value))
  dlg.querySelector('.domainHint').textContent=sync?
   'Hostinger takes priority for synced values. Status '+(sync.status||'—')+' · Expiry '+(sync.expiry||'—'):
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
  if(!name){error.textContent='Enter a domain such as example.com without a path.';return}
  if(create&&(!company||rows.some(x=>x.data.name.trim().toLowerCase()===company.toLowerCase()))){
   error.textContent='Enter a new company name or select the existing company.';return
  }
  if(!create&&!source)return
  const record=create?newRow():structuredClone(source),d=record.data
  if(create)d.name=company
  const existing=domainRows(record)
  if(existing.some(x=>x.name===name&&x.key!==key)){
   error.textContent='This company already has this domain. Edit its existing row.';return
  }
  if(key==='primary'||(!current&&!existing[0].name)){
   if(create)d.website='https://'+name
   if(businessDomain(d)!==name)d.manualDomain=name
   d.domainStatus=f.status.value
   d.domainDate=f.expiry.value
  }else{
   const field=current?.key||'extraDomain'+crypto.randomUUID().replaceAll('-','')
   d[field]=[name,f.status.value,f.expiry.value].join(' | ')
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
