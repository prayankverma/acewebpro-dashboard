'use strict'
const reportSections=['Business profile','Website details','Social media','Google Business Profile','Domains & hosting','Activity history']
const reportFormats={xlsx:'Excel',csv:'CSV',pdf:'PDF'}
let settingsTab='Preferences',recentReports=[],reportOwner=''
function clearReports(){
 recentReports=[]
 settingsTab='Preferences'
 reportOwner=''
}
function renderSettings(){
 const owner=canManageWorkspace()
 const identity=account?.me.email||'preview'
 if(reportOwner!==identity){clearReports();reportOwner=identity}
 const sections=new Map([
  ['Preferences',[workspacePrefs,'Table size, expiry notices, date, time zone and appearance']],
  ['Data Management',[dataManagement,owner?'Export and import business records and manage backups':account?.me.role==='viewer'?'Export business records':'Export and import business records']]
 ])
 if(owner){
  sections.set('Email & SMTP',[()=>smtpSettings()||'<p class="pad">Register the owner account in Users first.</p>','Configure the outgoing email account'])
  sections.set('Email Automation',[replyPanel,'Manage thank-you emails and review recent sends'])
  sections.set('Integrations',[integrationSettings,'Manage connected services and websites'])
 }
 const tabs=[...sections.keys()]
 if(!sections.has(settingsTab))settingsTab=tabs[0]
 const [content,description]=sections.get(settingsTab)
 $('#subtitle').textContent=description
 $('#panel').innerHTML='<div class="settingsPage"><div class="setTabs" role="group" aria-label="Settings sections">'+tabs.map(t=>'<button type="button" data-settings-tab="'+t+'" aria-pressed="'+(settingsTab===t)+'">'+t+'</button>').join('')+'</div>'+content()+'</div>'
 const panel=$('.settingsPage')
 panel.onclick=e=>{
  const setup=e.target.closest('[data-metform-setup]')
  if(setup){
   setup.disabled=true
   accountRequest('leadConnections').then(result=>{
    if(setup.isConnected&&canManageWorkspace())leadSetup(result.connected)
   }).catch(err=>notify(err.message)).finally(()=>setup.disabled=false)
   return
  }
  const t=e.target.closest('[data-settings-tab]')
  if(t){settingsTab=t.dataset.settingsTab;renderSettings();return}
  const action=e.target.closest('[data-report]')?.dataset.report
  if(action==='reset')renderSettings()
  if(action==='all'){
   const checks=Array.from(panel.querySelectorAll('[name=section]'))
   const value=checks.some(x=>!x.checked)
   checks.forEach(x=>x.checked=value);refreshReport()
  }
  if(action==='download')generateReport()
  if(action==='template')exportBook().catch(err=>notify(err.message))
  if(action?.startsWith('recent')){try{openReport(recentReports[Number(action.slice(6))])}catch(err){notify(err.message)}}
 }
 if(settingsTab==='Email Automation')bindReplyPanel()
 if($('#setBackups'))businessSnapshots()
 if(settingsTab==='Data Management'){
  panel.onchange=refreshReport
  refreshReport()
 }
}
function reportControls(){
 const choices=rows.slice().sort((a,b)=>a.data.name.localeCompare(b.data.name)).map(r=>'<label><input type=checkbox name=company value="'+esc(r.id)+'">'+esc(r.data.name)+'</label>').join('')
 return '<div class="setGrid"><section class="setCard"><h2>'+teamIcon('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')+' Export business details</h2>'+
 '<label>Businesses<select id="reportScope"><option value="all">All businesses ('+rows.length+')</option><option value="selected">Selected businesses</option></select></label>'+
 '<div id="companyPicks" class="setChecks" hidden>'+choices+'</div>'+
 '<div class="setLine"><h3>Include in export</h3><button class="link" data-report="all">Select all</button></div>'+
 '<div class="setChecks">'+reportSections.map((title,i)=>'<label><input type="checkbox" name="section" value="'+i+'" '+(i<5?'checked':'')+'>'+title+'</label>').join('')+'</div>'+
 '<h3 class="setDivider">File format</h3><div class="setFormats">'+Object.entries(reportFormats).map(([ext,title])=>'<label><input type="radio" name="format" value="'+ext+'" '+(ext==='xlsx'?'checked':'')+'><b class="setFile '+ext+'">'+ext.toUpperCase()+'</b>'+title+' (.'+ext+')</label>').join('')+'</div>'+
 '<div class="setLine"><button class="link" data-report="reset">Reset</button><button class="blue" data-report="download">Download export</button></div></section>'+
 '<div><section class="setCard"><h2>Export summary</h2><div id="reportInfo" aria-live="polite"></div><p class="setNote">Passwords and API keys are excluded. Review free-text notes before sharing.</p></section>'+
 '<section class="setCard"><h2>Recent exports</h2><div id="recentReports"></div></section></div></div>'
}
function reportSelection(){
 const all=$('#reportScope').value==='all'
 const values=name=>Array.from(document.querySelectorAll('.settingsPage input[name='+name+']:checked'),x=>x.value)
 const ids=new Set(values('company'))
 return {all,items:all?rows:rows.filter(r=>ids.has(r.id)),sections:values('section').map(Number),format:values('format')[0]}
}
function refreshReport(){
 const {all,items,sections,format}=reportSelection()
 $('#companyPicks').hidden=all
 $('[data-report="all"]').textContent=sections.length===reportSections.length?'Clear all':'Select all'
 const button=$('[data-report="download"]')
 button.disabled=!items.length||!sections.length
 button.textContent=format==='pdf'?'Print / Save as PDF':'Download export'
 $('#reportInfo').innerHTML=[['Businesses',items.length],['Sections',sections.length],['Format',reportFormats[format]]].map(([k,v])=>'<div class="setLine">'+k+'<b>'+v+'</b></div>').join('')+'<p><b class="setFile '+format+'">'+format.toUpperCase()+'</b> Business-details.'+format+'</p>'
 $('#recentReports').innerHTML=recentReports.map((r,i)=>'<div class="setLine"><div><b>'+esc(r.title)+'</b><p>'+esc(date(r.time))+' &middot; '+reportFormats[r.format]+'</p></div><button data-report="recent'+i+'">'+(r.format==='pdf'?'Print':'Download')+'</button></div>').join('')||'<p>Exports from this session will appear here.</p>'
}
function reportData(items,sections){
 const keys=i=>Object.keys(groups[i][1])
 const hosting=['provider','host','hostDate']
 const sectionsKeys=[keys(0).filter(k=>k!=='name'),keys(1).filter(k=>!hosting.includes(k)&&k!=='domainDate'),nets.flatMap(n=>keys(groups.findIndex(([title])=>title===n))),[7,8,9].flatMap(keys),hosting,[]]
 const fields=sections.flatMap(i=>sectionsKeys[i])
 const domain=sections.includes(4),history=sections.includes(5)
 const caption=k=>{
  if(k.includes('_'))return k.split('_')[0]+' / '+labels[k]
  if(sectionsKeys[3].includes(k))return 'GMB / '+labels[k]
  if(k==='website')return 'Business profile / Website URL'
  return labels[k]
 }
 const header=['Business',...fields.map(caption),...(domain?['Domains (name / status / registration / expiry)']:[]),...(history?['Changed on','Changed by','Field','Previous value','New value']:[])]
 const data=[header],reports=[]
 for(const r of items){
  const base=[r.data.name,...fields.map(k=>r.data[k]??'')]
  if(domain)base.push(domainRows(r).filter(x=>x.name||x.state||x.end).map(x=>[x.name,x.state,x.registered,x.end].map(v=>v||'-').join(' / ')).join('\n'))
  const changes=history?r.log.filter(([k])=>Object.hasOwn(labels,k)||domainKey(k)||['domainStatus','manualDomain','companyLogo'].includes(k)).map(([k,a,b,t,actor])=>[date(t),activityAuthor(actor,t),domainLabel(k),a,b]):[]
  if(changes.length)for(const entry of changes)data.push([...base,...entry])
  else data.push(history?[...base,'','','','','']:base)
  reports.push({r,base,changes})
 }
 return {data,reports}
}
function reportCSV(data){
 const cell=value=>{
  let v=String(value??'')
  if(/^\s*[=+@-]|^[\t\r\n]/.test(v))v="'"+v
  return '"'+v.replaceAll('"','""')+'"'
 }
 return new Blob(['\uFEFF',data.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
}
function reportPrint({data,reports}){
 const lines=(names,values)=>values.map((v,i)=>v!==''&&v!=null?'<tr><th>'+esc(names[i])+'</th><td>'+esc(v)+'</td></tr>':'').join('')
 return reports.map(({r,base,changes})=>'<section>'+businessLogo(r)+'<h1>'+esc(base[0])+'</h1><table>'+lines(data[0].slice(1),base.slice(1))+'</table>'+(changes.length?'<h2>Activity history</h2>'+changes.map(c=>'<table>'+lines(data[0].slice(-5),c)+'</table>').join(''):'')+'</section>').join('')
}
function openReport(report){
 if(!report)return
 if(report.format==='pdf'){
  const win=window.open('','_blank')
  if(!win)throw Error('Allow pop-ups to print the report.')
  win.opener=null
  win.document.write('<!doctype html><meta charset="utf-8"><title>Business-details</title><style>body{font:14px Arial;color:#061a37}section+section{break-before:page}img{width:120px;height:40px;object-fit:contain}table{width:100%;border-collapse:collapse;margin-bottom:20px;table-layout:fixed}tr{break-inside:avoid}th,td{text-align:left;padding:8px;border-bottom:1px solid #ddd;overflow-wrap:anywhere;white-space:pre-wrap}th{width:33%}</style>'+report.content)
  win.document.close()
  win.focus();win.print()
 }else{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(report.content);a.download='Business-details.'+report.format;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
 }
}
async function generateReport(){
 const {items,sections,format,all}=reportSelection()
 if(!items.length||!sections.length)return
 const button=$('[data-report="download"]'),identity=reportOwner
 button.disabled=true
 try{
  const result=reportData(items,sections)
  const content=format==='xlsx'?await downloadWorkbook('Businesses','Business-details.xlsx',result.data,true):format==='csv'?reportCSV(result.data):reportPrint(result)
  if(identity!==reportOwner||!button.isConnected)return
  const report={content,format,time:Date.now(),title:items.length===1?items[0].data.name:all?'All businesses':items.length+' businesses'}
  openReport(report)
  recentReports=[report,...recentReports].slice(0,3)
 }catch(err){notify(err.message)}
 finally{if(button.isConnected)refreshReport()}
}

function workspacePrefs(){
 const select=(k,title,values)=>'<label>'+title+'<select data-workspace="'+k+'">'+values.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(pref[k]??'')===String(v)?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>'
 const numbers=a=>a.map(n=>[n,String(n)])
 const zones=Intl.supportedValuesOf?.('timeZone')||['Asia/Kolkata','America/Toronto','Europe/London']
 return '<section class="setCard"><h2>Dashboard preferences</h2><p>Saved in this browser. Date and time settings apply to dashboard timestamps.</p><div class="fields">'+
 select('size','Default rows per page',numbers([5,10,20,50,100]))+select('days','Expiry notice (days)',numbers([7,14,30,60,90]))+
 select('dateFormat','Date format',[['','29 Dec 2026'],['short','29/12/2026'],['us','12/29/2026']])+
 select('zone','Time zone',[['','Device time zone'],['UTC','UTC'],...zones.map(z=>[z,z])])+
 select('theme','Appearance',[['','Light'],['dark','Dark']])+'</div></section>'
}
function dataManagement(){
 return reportControls()+
 (account?.me.role==='viewer'?'':'<section class="setCard"><h2>Import businesses</h2><p>Use the complete Excel template for imports. Leave ID and revision blank for new businesses. Existing rows update matching records. Custom reports cannot be imported.</p><div class="setButtons"><button data-report="template">Download Excel template</button>'+btn('Import Excel','import','blue')+'</div></section>')+
 (canManageWorkspace()?'<section class="setCard"><h2>Business backups</h2><p>Keep up to four snapshots of business records and logos in this database. Weekly backups run on the next owner visit when due. Accounts, leads and activity logs are excluded.</p><div id="setBackups">Loading backups…</div></section>':'')
}
function workspaceDate(t){
 const opts={dateStyle:pref.dateFormat?'short':'medium',timeStyle:'short'}
 if(pref.dateFormat)Object.assign(opts,{dateStyle:undefined, timeStyle:undefined,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})
 if(pref.zone)opts.timeZone=pref.zone
 return new Date(t).toLocaleString(pref.dateFormat==='us'?'en-US':'en-GB',opts)
}
function applyAppearance(){
 document.body.classList.toggle('workspaceDark',pref.theme==='dark')
}
document.addEventListener('change',e=>{
 const k=e.target.dataset.workspace
 if(!k)return
 pref[k]=['size','days'].includes(k)?Number(e.target.value):e.target.value
 try{localStorage.setItem('acePref',JSON.stringify(pref))}catch{notify('Saved for this session only')}
 applyAppearance()
})
function integrationSettings(){
 const services=[
 ['Google Search Console',scStatus,11,'scConnect'],
 ['Google Analytics',gaStatus,12,'gaConnect'],
 ['Google Business Profile',gbpConfig,4,'gbpConnect'],
 ['PageSpeed Insights',{configured:speedState.keyed},13,'']
 ]
 return '<section class="setCard"><h2>Connected services</h2>'+services.map(([name,info,to,action])=>{
  const paused=to===4&&!info.enabled
  const toggle=to===4?btn(paused?'Enable automatic tracking':'Turn off automatic tracking','gbpTracking'):''
  const connected=to===11?info.oauth:info.configured
  const status=paused?'Tracking off':to===13?(info.configured?'API key configured':'No API key'):info.configured?'Connected':'Not connected'
  return '<div class="setLine"><div><b>'+name+'</b><p>'+status+'</p></div><div class="setButtons">'+toggle+(!paused&&action&&info.oauthReady?btn(connected?'Reconnect':'Connect',action):'')+btn('Open','go:'+to)+'</div></div>'
 }).join('')+'<div class="setLine"><div><b>MetForm</b><p>WordPress plugin and website keys</p></div><div class="setButtons"><button data-metform-setup>Connect website</button>'+btn('Open','go:14')+'</div></div></section>'+hostPanel()
}
let snapshotBusy=false
async function businessSnapshots(action='status',id=''){
 if(!canManageWorkspace()||preview||snapshotBusy)return
 snapshotBusy=true
 try{
  if(action==='restore'){
   const {records,stamp}=await accountRequest('businessBackup',{action:'read',id})
   const items=records.map(({id,data})=>{
    const row=rows.find(x=>x.id===id)
    const {companyLogo='',...fields}=data
    return {id,rev:row?.rev??0,data:fields,logo:companyLogo,logoChanged:true}
   })
   const added=items.filter(r=>!r.rev).length
   if(!confirm('Restore '+date(stamp*1000)+'? This will replace '+(items.length-added)+' business records and recreate '+added+'. Other businesses and synced Google fields are preserved.'))return
   if(await save(items))setTimeout(()=>businessSnapshots(),0)
   return
  }
  const result=await accountRequest('businessBackup',{action})
  if(action==='due'&&result.created)notify('Weekly business backup created.')
  const box=$('#setBackups')
  if(!box)return
  box.innerHTML='<div class="setButtons"><button class="blue" data-backup="create">Back up now</button><button data-backup="'+(result.weekly?'off':'on')+'">'+(result.weekly?'Disable':'Enable')+' weekly backups</button></div>'+
   result.list.map(x=>'<div class="setLine">'+esc(date(x.stamp*1000))+' &middot; '+Number(x.total)+' businesses<button data-backup="restore" data-snapshot="'+esc(x.id)+'">Restore</button></div>').join('')
 }catch(err){if($('#setBackups'))$('#setBackups').textContent=err.message;notify(err.message)}
 finally{snapshotBusy=false}
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-backup]')
 if(button)businessSnapshots(button.dataset.backup,button.dataset.snapshot)
})

function replyPanel(){
 if(!rows.length)return '<section class="setCard">Add a business to configure email automation.</section>'
 return '<section class="setCard"><h2>Email Automation</h2><div class="setLine"><b id="replyCount" aria-live="polite"></b><button type="button" class="blue" id="replyAll" disabled>Enable all</button></div><label>Business<select id="replyBusiness">'+leadOptions('')+'</select></label><p>Send one thank-you email per new MetForm enquiry with a valid email address. Saved-entry imports are excluded. Turn off any matching WordPress confirmation to avoid duplicate emails.</p></section><div id="replyEditor" aria-live="polite"></div>'
}
function bindReplyPanel(){
 const picker=$('#replyBusiness'),editor=$('#replyEditor')
 if(!picker)return
 const all=$('#replyAll'),count=$('#replyCount')
 async function load(){
  all.disabled=true
  const business=picker.value,row=rows.find(r=>r.id===business)
  picker.disabled=true
  editor.textContent='Loading settings…'
  try{
   const result=await accountRequest('replyGet',{business})
   if(editor.isConnected)show(row,result)
  }catch(e){editor.textContent=e.message}
  finally{picker.disabled=false}
 }
 function show(row,{rule,ready,sender,log,total,active,autoColor,sample}){
  const d=row.data,business=row.id
  const enable=active<total
  count.textContent=active+' of '+total+' businesses enabled'
  all.textContent=enable?'Enable all':'Disable all'
  all.disabled=false
  all.onclick=()=>{
   const prompt=enable?'Enable automatic thank-you emails for future enquiries at all '+total+' current businesses? Existing templates will be kept. Businesses without a template will use the default message.':'Disable automatic thank-you emails for all '+total+' current businesses? Templates will be kept.'
   if(confirm(prompt))run('replyAll',{enabled:enable})
  }
  editor.innerHTML='<div class="setGrid"><form class="setCard" id="replyForm"><div class="setLine"><h2>Thank-you email</h2><label class="replySwitch"><input type="checkbox" name="enabled" '+(rule.enabled?'checked':'')+'> Enabled</label></div>'+
   (!ready?'<p>Set up Email &amp; SMTP before enabling.</p>':'')+
   '<label>Subject<input name="subject" required maxlength="180"></label><label>Message<textarea name="message" rows="9" required maxlength="4000"></textarea></label>'+
   '<p>Use {name} for the customer and {business} for your business. Missing names use “there”.</p><fieldset class="mailTheme"><legend>Email theme</legend><label><input type="checkbox" name="automatic"> Use logo color</label><label>Accent <input type="color" name="accent"><output></output></label></fieldset>'+
   '<p>Light shades are darkened for readability. Navy is used when no logo color is detected.</p>'+
   '<div class="mailButtons"><button class="blue">Save settings</button>'+(ready&&account.me.email?'<button type="button" id="replyTest">Send test to me</button>':'')+'</div></form>'+
   '<section class="setCard mailPreview"><div class="setLine"><h2>Email preview</h2><div class="mailButtons"><button aria-pressed="true" data-width="600">Desktop</button><button aria-pressed="false" data-width="360">Mobile</button></div></div><p>From '+esc(sender)+'</p><p>Replies go to '+esc(d.email||sender)+'</p><p id="replySubject"></p><div id="replyCanvas"></div></section></div>'+
   '<section class="setCard"><div class="setLine"><h2>Recent emails</h2><button id="replyReload">Refresh</button></div><p>Last 30 email records, including skipped replies. Sent means the SMTP server accepted the message.</p><div class="replyLog">'+
   (log.map((entry,i)=>'<div><span>'+esc(entry.email)+'</span><span>'+esc(new Date(entry.updated*1000).toLocaleString())+'</span><b class="reply'+esc(entry.state)+'">'+esc(entry.state)+'</b><span>'+(entry.state==='Failed'&&ready&&rule.enabled?'<button data-retry="'+i+'">Retry</button>':'')+'</span></div>').join('')||'<p>No email records found.</p>')+'</div></section>'
  const form=editor.querySelector('form'),fields=form.elements
  fields.subject.value=rule.subject
  fields.message.value=rule.message
  fields.automatic.checked=!rule.color
  fields.accent.value=rule.color||autoColor
  const canvas=editor.querySelector('#replyCanvas')
  const shadow=canvas.attachShadow({mode:'open'})
  const template=document.createElement('template')
  template.innerHTML=sample
  const logo=template.content.querySelector('img')
  if(logo)logo.src='data:image/png;base64,'+row.logo
  const missing=[]
  if(!template.content.querySelector('a[href^="tel:"]'))missing.push('Primary phone')
  if(!template.content.querySelector('a[href^="mailto:"]'))missing.push('Business email')
  if(missing.length){
   const hint=document.createElement('p')
   hint.textContent='To show '+missing.join(' and ')+' in this email, update the business profile under Businesses.'
   form.querySelector('.mailButtons').before(hint)
  }
  shadow.append(template.content)
  const accents=[...shadow.querySelectorAll('[style*="#061a37"]')].map(el=>[el,el.getAttribute('style')])
  const message=shadow.querySelector('[data-reply-body]')
  message.style.whiteSpace='pre-line'
  editor.querySelectorAll('[data-width]').forEach(button=>button.onclick=()=>{
   canvas.style.maxWidth=button.dataset.width+'px'
   editor.querySelectorAll('[data-width]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)))
  })
  fields.accent.oninput=()=>{fields.automatic.checked=false}
  const values=()=>({enabled:fields.enabled.checked,subject:fields.subject.value,message:fields.message.value,color:fields.automatic.checked?'':fields.accent.value})
  function preview(){
   const fill=v=>v.replace(/\{(name|business)\}/g,(_,k)=>k==='name'?'Alex':d.name)
   editor.querySelector('#replySubject').textContent=fill(fields.subject.value)
   message.replaceChildren(...fill(fields.message.value).trim().split(/\n[ \t]*\n+/).map((text,i)=>{
    const p=document.createElement('p')
    p.style.margin=i?'14px 0 0':'0'
    p.textContent=text
    return p
   }))
   if(fields.automatic.checked)fields.accent.value=autoColor
   const color=mailAccent(fields.accent.value)
   form.querySelector('output').textContent=color
   for(const [el,style] of accents)el.setAttribute('style',style.replaceAll('#061a37',color))
  }
  const test=editor.querySelector('#replyTest')
  if(test)test.onclick=()=>{
   if(form.reportValidity()&&confirm('Send a test of this draft to '+account.me.email+'?'))run('replyTest',values())
  }
  preview()
  form.oninput=()=>{preview();all.disabled=true;count.textContent='Save your changes before updating all businesses.'}
  let busy=false
  async function run(op,values){
   if(busy)return
   const wasDisabled=all.disabled
   busy=true;picker.disabled=true;all.disabled=true
   const controls=[...editor.querySelectorAll('button,input,textarea')]
   controls.forEach(el=>el.disabled=true)
   try{
    const result=await accountRequest(op,{business,...values})
    if(!editor.isConnected)return
    if(op==='replyTest'){notify('Test email accepted by SMTP.');return}
    show(row,result)
    notify(op==='replyAll'?(enable?'Enabled for all businesses.':'Disabled for all businesses.'):op==='replySave'?'Email automation saved.':'Retry complete. Check the email status.')
   }catch(e){notify(e.message)}
   finally{busy=false;picker.disabled=false;if(form.isConnected)all.disabled=wasDisabled;controls.forEach(el=>el.disabled=false)}
  }
  form.onsubmit=e=>{
   e.preventDefault()
   if(fields.enabled.checked&&!rule.enabled&&!confirm('Send automatic replies to future MetForm enquiries for '+d.name+'?'))return
   run('replySave',values())
  }
  editor.querySelector('#replyReload').onclick=load
  editor.querySelectorAll('[data-retry]').forEach(btn=>btn.onclick=()=>{
   const entry=log[Number(btn.dataset.retry)]
   if(confirm('Retry the saved template to '+entry.email+'?'))run('replyRetry',{event:entry.event_id})
  })
 }
 picker.onchange=load
 load()
}

// Match replyAccent in reply-template.php for the local draft preview.
function mailAccent(hex){
 let rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16))
 while(true){
  const [r,g,b]=rgb.map(v=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4)
  if(.2126*r+.7152*g+.0722*b<=.183)return '#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('')
  rgb=rgb.map(v=>Math.floor(v*.94))
 }
}
