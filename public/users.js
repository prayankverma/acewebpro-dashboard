let account=null, authEmail='',authState={},authWait=false
const isOwner=()=>account?.me.role==='owner'
async function accountRequest(op,fields={}){
 const r=await fetch('index.php?api',{method:'POST',headers:{'X-Ace':'1','Content-Type':'application/json'},body:JSON.stringify({op,...fields})})
 if(!r.ok)throw Error('Server error '+r.status)
 const result=await r.json()
 if(result.error)throw Error(result.error)
 if(result.login){location.reload();throw Error('Please sign in again.')}
 return result
}
function signPassword(name,label,reset=false){
 const id='sign-'+name
 return `<label for="${id}">${label}</label><div class="secretBox"><input id="${id}" type="password" name="${name}" required autocomplete="${reset?'new-password':'current-password'}" ${reset?'minlength="12" maxlength="72"':''} placeholder="${reset?'At least 12 characters':'Enter your password'}">
 <button type="button" data-eye="${id}" aria-controls="${id}" aria-label="Show password" aria-pressed="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3l18 18"/></svg></button></div>`
}
document.addEventListener('click',e=>{
 const b=e.target.closest('#login [data-eye]')
 if(!b)return
 const input=document.getElementById(b.dataset.eye),show=input.type==='password'
 input.type=show?'text':'password'
 b.setAttribute('aria-pressed',String(show))
 b.setAttribute('aria-label',show?'Hide password':'Show password')
})
function signForm(mode='password',message=''){
 const setup=!authState.ownerSet,reset=mode.startsWith('reset'),verify=mode.endsWith('Code')
 const title=setup?'Administrator sign-in':verify?'Check your email':reset?'Reset your password':'Welcome back'
 const hint=setup?'Use your administrator password to continue.':verify?'Enter the six-digit code sent to '+authEmail:reset?'Enter your work email to receive a reset code.':'Sign in to your AceWebPro workspace.'
 const email='<label for="signEmail">Email address</label><input id="signEmail" name="email" type="email" autocomplete="username" required maxlength="190" placeholder="you@company.com" value="'+esc(authEmail)+'">'
 const code='<label for="signCode">Verification code</label><input id="signCode" name="code" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000">'
 const switchTo=(m,label)=>btn(label,'auth:'+m,'link')
 const tabs=!setup&&!reset&&!verify
 login.innerHTML=`<form data-mode="${mode}">
 <div class="signBrand"><img src=login-logo.webp width=156 height=78 alt=AceWebPro></div>
 <h2 id="signTitle">${title}</h2><p class="signHint">${esc(hint)}</p>
 ${tabs?`<div class="signModes">${['password','otp'].map(m=>'<button type="button" aria-pressed="'+(mode===m)+'" data-a="auth:'+m+'">'+(m==='otp'?'Email OTP':'Password')+'</button>').join('')}</div>`:''}
 ${!setup&&!verify?email:''}
 ${setup||mode==='password'?signPassword('password','Password'):verify?code+(reset?signPassword('newPassword','New password',true)+signPassword('repeat','Confirm password',true):''):''}
 ${!setup&&mode==='password'?switchTo('reset','Forgot password?'):''}
 <p role="status" aria-live="polite">${esc(message)}</p>
 <button type="submit" class="blue">${setup||mode==='password'?'Sign in':verify?reset?'Save new password':'Verify and sign in':reset?'Send reset code':'Send email OTP'}</button>
 ${verify?switchTo(reset?'reset':'otp','Request another code'):''}
 ${!setup&&(reset||verify)?switchTo('password','Back to sign in'):''}</form>`
 if(!login.open)login.showModal()
 login.querySelector('input').focus()
}
function newPass(){return '<label>New password<input type=password name=newPassword minlength=12 maxlength=72 autocomplete=new-password required placeholder="At least 12 characters"></label><label>Confirm password<input type=password name=repeat required autocomplete=new-password></label>'}

const accountForm=(op,title,content,action)=>`<form class="people" data-op="${op}"><h2>${title}</h2>${content}<button class=blue>${action}</button></form>`
function smtpSettings(){
 if(!isOwner()||!account.owner)return ""
 const {mail,me}=account
 return accountForm('smtp','Notification email (SMTP)','<p>notification@workspace.acewebpro.com · SMTP over TLS, port 465</p><p>'+(mail?'Configured. Replace only when rotating the mailbox password.':'Connect the mailbox to enable OTP, account recovery and notifications.')+'</p><label>Mailbox password<input name=secret type=password autocomplete=new-password required></label><p>A test email will be sent to '+esc(me.email)+' before saving.</p>','Send test and save')
}
function moduleAccessFields(ids=null){
 const limited=Array.isArray(ids)
 const choices=[0,1,2,13,11,12,3,4,7,9,6].map(id=>
  '<label><input type="checkbox" name="modules" value="'+id+'" '+(limited&&ids.includes(String(id))?'checked':'')+'>'+esc(pages[id])+'</label>').join('')
 return '<label>Module access<select name="scope"><option value="all">All member modules</option><option value="selected" '+(limited?'selected':'')+'>Selected modules only</option></select></label>'+
  '<div class="moduleScope" '+(limited?'':'hidden')+'><small>Choose at least one module. Business names, logos and website addresses appear where needed across trackers. Activity shows changes from selected modules.</small>'+choices+'</div>'
}
function canAccess(page){
 const ids=account?.me.modules
 return !Array.isArray(ids)||ids.includes(String(page))
}
document.addEventListener('change',e=>{
 if(e.target.matches('form.people select[name=scope]'))e.target.form.querySelector('.moduleScope').hidden=e.target.value!=='selected'
})
function usersPage(){
 const {members,owner,mail}=account
 const fields='<label>Full name<input name=name maxlength=100 required></label><label>Email address<input name=email type=email maxlength=190 required></label>'
 if(!owner)return accountForm('claim','Register your administrator account','<p>Choose your email carefully. It will receive reset codes. Your current admin password will stop working once saved.</p><div class=fields>'+fields+'<label>Current admin password<input type=password name=password required autocomplete=current-password></label>'+newPass()+'</div>','Register owner')
 $('#add').hidden=!mail
 $('#cards').innerHTML=teamStats(members)
 return '<section class="teamPanel">'+(mail?'':'<div class=pad>Connect the notification mailbox in '+btn('Settings','go:6','link')+' to add users.</div>')+
 '<div class="teamTools"><h2 id="teamCount">Team members ('+members.length+')</h2>'+
 '<input type="search" id="teamQuery" placeholder="Search name or email" aria-label="Search name or email">'+
 '<select id="teamRole" aria-label="Filter by role"><option value="">All roles</option><option value="owner">Owner</option><option value="editor">Editor</option><option value="viewer">Viewer</option></select>'+
 '<select id="teamStatus" aria-label="Filter by status"><option value="">All statuses</option><option value="active">Active</option><option value="disabled">Disabled</option><option value="never">Never logged in</option></select></div>'+
 '<div id="teamResults">'+teamTable(members.map((u,i)=>({u,i})))+'</div></section>'
}
function addTeamUser(){
 if(!isOwner()||!account.owner||!account.mail)return
 const fields='<label>Full name<input name=name maxlength=100 required></label><label>Email address<input name=email type=email maxlength=190 required></label>'
 const add=accountForm('addUser','Add user','<p>Members can view and export data in allowed modules. Editors can also update them. Only you can delete records and manage access.</p><div class=fields>'+fields+'<label>Access<select name=role><option value=viewer>Viewer</option><option value=editor>Editor</option></select></label></div>'+moduleAccessFields()+'<p>Users sign in by email OTP or set their first password using Forgot password. Adding a user sends no email.</p>','Add user')
 drawer.innerHTML='<header><h2>New team member</h2><span></span>'+btn('&times;','close')+'</header>'+add
 drawer.showModal()
 drawer.scrollTop=0
 drawer.querySelector('[name=name]').focus()
}
function teamIcon(path){
 return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
}
function teamStats(members){
 const active=members.filter(u=>+u.enabled).length
 const circle='M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 '
 return [
  ['Total users',members.length,'blue','M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M17 4q6 4 0 8M19 15q3 1 3 6'],
  ['Active users',active,'green',circle+'M8 12l3 3 5-6'],
  ['Never logged in',members.filter(u=>!+u.last_login).length,'amber',circle+'M12 6v6l4 2'],
  ['Disabled users',members.length-active,'red',circle+'M5 5l14 14']
 ].map(([title,count,color,path])=>'<div class="teamStat"><span data-tone="'+color+'">'+teamIcon(path)+'</span><div>'+title+'<b>'+count+'</b></div></div>').join('')
}
function teamTable(items){
 if(!items.length)return '<p class="pad" role="status">No users match these filters.</p>'
 return table(['User','Role','Module access','Status','Last login','Actions'],items.map(({u,i})=>{
  const self=u.level_name==='owner',active=!!+u.enabled,name=esc(u.display_name)
  const initials=profileImage(u.display_name,u.photo)
  const user='<div class="teamIdentity"><span data-tone="'+(self?'purple':['blue','green','amber'][i%3])+'">'+initials+'</span><div><b>'+name+'</b>'+(self?' <span class="teamBadge" data-tone="blue">You</span>':'')+'<div class="teamEmail"><span>'+esc(u.email)+'</span><button type="button" data-copy-email="'+i+'" title="Copy email" aria-label="Copy email for '+name+'">'+teamIcon('M9 9h12v12H9Z M15 6V3H3v12h3')+'</button></div></div></div>'
  const role='<span class="teamBadge" data-tone="'+(self?'purple':u.level_name==='editor'?'blue':'gray')+'">'+esc(u.level_name)+'</span>'
  const status='<span class="teamBadge" data-tone="'+(active?'green':'red')+'">&#9679; '+(active?'Active':'Disabled')+'</span>'
  const edit='<button type="button" aria-label="Edit '+name+'" data-a="editUser:'+i+'">'+teamIcon('M4 16L17 3l4 4L8 20l-5 1Z M14 6l4 4')+'</button>'
  const more=self?'':'<button type="button" aria-label="Actions for '+name+'" popovertarget="teamMenu'+i+'">&#8226;&#8226;&#8226;</button><div popover id="teamMenu'+i+'" class="teamMenu">'+(active?btn('Notify','notice:'+i):'')+btn(active?'Disable':'Enable','toggle:'+i)+'</div>'
  const scope=Array.isArray(u.modules)?u.modules.length+' selected':'All modules'
  const access=self?scope:'<button type="button" class="link" data-access-user="'+i+'" aria-label="Manage module access for '+name+'">'+scope+'</button>'
  return [user,role,access,status,+u.last_login?date(u.last_login*1000):'Never logged in','<div class="teamActions">'+edit+more+'</div>']
 }))
}
function filterTeam(){
 const term=$('#teamQuery').value.trim().toLowerCase(),role=$('#teamRole').value,status=$('#teamStatus').value
 const items=account.members.map((u,i)=>({u,i})).filter(({u})=>
  (!role||u.level_name===role)&&(!status||(status==='never'?!+u.last_login:!!+u.enabled===(status==='active')))&&
  (u.display_name+' '+u.email).toLowerCase().includes(term))
 $('#teamCount').textContent='Team members ('+items.length+')'
 $('#teamResults').innerHTML=teamTable(items)
}
document.addEventListener('input',e=>{if(e.target.id==='teamQuery')filterTeam()})
document.addEventListener('change',e=>{if(['teamRole','teamStatus'].includes(e.target.id))filterTeam()})
document.addEventListener('click',e=>{
 const access=e.target.closest('[data-access-user]')
 if(access&&isOwner()){
  editUser(Number(access.dataset.accessUser))
  drawer.querySelector('[name=scope]').focus()
  return
 }
 const emailButton=e.target.closest('.teamEmail [data-copy-email]')
 if(emailButton&&isOwner())return copy(account.members[+emailButton.dataset.copyEmail].email)
 const button=e.target.closest('.teamActions [popovertarget]')
 if(button){
  const menu=button.popoverTargetElement,rect=button.getBoundingClientRect()
  menu.style.right=Math.max(8,innerWidth-rect.right)+'px'
  menu.style.top=(rect.bottom+110>innerHeight?Math.max(8,rect.top-104):rect.bottom+4)+'px'
 }
 e.target.closest('.teamMenu button')?.parentElement.hidePopover()
})
function messageForm(i){
 const u=account.members[i]
 drawer.innerHTML='<form class=people data-op=notifyUser><h2>Send notification</h2><label>To<input type=email readonly name=email value="'+esc(u.email)+'"></label><label>Message<textarea name=message rows=8 required maxlength=3500>Sign in at https://workspace.acewebpro.com/ with this email. Choose email OTP or use Forgot password to create a password.</textarea></label>'+btn('Cancel','close')+' <button class=blue>Send email</button></form>'
 drawer.showModal()
}
document.addEventListener('submit',async e=>{
 const f=e.target,mode=f.dataset.mode,op=f.dataset.op
 if(!mode&&!op)return
 e.preventDefault()
 if(authWait)return
 const formData=new FormData(f)
 const fields=Object.fromEntries(formData)
 if(fields.scope==='selected'){
  fields.modules=formData.getAll('modules')
  if(!fields.modules.length){
   const first=f.querySelector('[name=modules]')
   first.setCustomValidity('Choose at least one module.')
   first.reportValidity()
   first.setCustomValidity('')
   return
  }
 }else delete fields.modules
 const msg=t=>{if(!mode)return notify(t);const box=f.querySelector('[role=status]');box.className='signError';box.textContent=t}
 if(fields.newPassword&&fields.newPassword!==fields.repeat)return msg('Passwords do not match.')
 delete fields.repeat
 authWait=true
 const submit=mode&&f.querySelector('button[type=submit]')
 const caption=submit?.textContent
 if(submit&&(mode==='password'||mode==='otpCode'))submit.textContent='Signing in…'
 f.querySelectorAll('button').forEach(b=>b.disabled=true)
 try{
 if(op){
 await accountRequest(op,fields)
 f.reset();drawer.close()
 if(await api()){render();notify(op==='notifyUser'?'Email accepted by SMTP server.':op==='smtp'?'Test sent and settings saved.':'Account saved.')}
 }else{
 authEmail=fields.email?.trim()||authEmail
 if(mode==='otp'||mode==='reset'){
 await accountRequest('requestCode',{email:authEmail,purpose:mode==='reset'?'reset':'login'})
 signForm(mode+'Code','The code expires in 10 minutes.')
 }else if(mode==='resetCode'){
 await accountRequest('resetPassword',{...fields,email:authEmail})
 signForm('password','Password updated. Sign in with your new password.')
 }else{
 const result=await accountRequest(mode==='password'?'login':'verifyCode',{...fields,email:authEmail,loadDashboard:true})
 authEmail=''
 const loaded=result.rows?applyDashboard(result):await api()
 if(loaded)go(account.owner?0:10)
 }
 }
 }catch(err){msg(err.message)}finally{authWait=false;if(submit)submit.textContent=caption;f.querySelectorAll('button').forEach(b=>b.disabled=false)}
})
function editUser(i){
 const u=account.members[i],self=u.level_name==='owner'
 drawer.innerHTML=`<form class="people" data-op="editUser">
 <h2>${self?'Edit my account':'Edit user'}</h2>
 <div class="photoEditor">
 <div class="photoCircle" aria-hidden="true"></div>
 <div><b>Profile picture</b><small>JPG, PNG or WebP up to 5 MB. Centered square crop.</small>
 <input hidden type=file accept="image/jpeg,image/png,image/webp" aria-label="Profile picture">
 <input type=hidden name=photo value="${esc(u.photo||'')}">
 <button type=button data-upload-photo>Upload photo</button> <button type=button class=link data-clear-photo>Remove</button>
 <small role=status></small></div></div>
 <input type=hidden name=original value="${esc(u.email)}">
 <input type=hidden name=version value="${Number(u.version_no)}">
 <label>Full name<input name=name required maxlength=100 value="${esc(u.display_name)}"></label>
 <label>Email address<input type=email name=email required maxlength=190 value="${esc(u.email)}"></label>
 <div class="fields"><label>Mobile number<input type=tel name=phone maxlength=40 placeholder="Optional" value="${esc(u.phone||'')}"></label>
 <label>Job title<input name=job_title maxlength=100 placeholder="Optional" value="${esc(u.job_title||'')}"></label></div>
 <div id=emailChange hidden>
 <p>${self?'Use this new email next time you sign in. Your password stays the same.':'This clears the previous password. The member must use email OTP or Forgot password at the new address.'}</p>
 <label>Confirm new email<input type=email name=confirmEmail autocomplete=off maxlength=190></label>
 <label>Your owner password<input type=password name=currentPassword autocomplete=current-password></label>
 </div>
 ${self?'<input type=hidden name=role value=owner><p>Owner access is protected.</p>':'<label>Access<select name=role><option value=viewer>Viewer</option><option value=editor>Editor</option></select></label>'+moduleAccessFields(u.modules)+'<p>Viewers can read and export data in allowed modules. Editors can also update them. Saving changes signs the member out.</p>'}
 ${btn('Cancel','close')} <button class=blue>Save changes</button></form>`
 const f=drawer.querySelector('form'),box=f.querySelector('#emailChange')
 bindProfilePhoto(f,u)
 f.elements.role.value=u.level_name
 const refresh=()=>{
  const changed=f.elements.email.value.trim().toLowerCase()!==u.email.toLowerCase()
  box.hidden=!changed
  box.querySelectorAll('input').forEach(el=>{el.required=changed;el.disabled=!changed;if(!changed)el.value=''})
 }
 f.elements.email.oninput=refresh;refresh()
 drawer.showModal();drawer.scrollTop=0
}


function renderProfileMenu(){
 const menu=$('#profileMenu')
 menu.open=false
 menu.hidden=!account
 if(!account)return
 const {name,email,role}=account.me
 const avatar='<b class="avatar" aria-hidden="true">'+profileImage(name,account.me.photo)+'</b>'
 const title=esc(role.charAt(0).toUpperCase()+role.slice(1))
 menu.querySelector('summary').innerHTML=avatar+'<div>'+esc(name)+'<p>'+title+'</p></div>'+teamIcon('M6 9l6 6 6-6')
 const action=(id,path,label)=>'<button type="button" data-a="'+id+'">'+teamIcon(path)+label+'</button>'
 $('#profileCard').innerHTML='<div class="profileIdentity">'+avatar+'<div><strong>'+esc(name)+'</strong>'+(account.me.job_title?'<small>'+esc(account.me.job_title)+'</small>':'')+'<small>'+esc(email)+'</small><b>'+title+'</b></div></div>'+
  (isOwner()?action('myProfile','M4 16L17 3l4 4L8 20l-5 1Z M14 6l4 4',email?'Edit profile':'Set up profile'):'')+
  (canAccess(6)?action('go:6','M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z','Settings'):'')+
  action('logout','M10 4H4v16h6M9 12h12m-5-5 5 5-5 5','Sign out')
}
document.addEventListener('click',e=>{
 const menu=$('#profileMenu')
 if(!menu?.open)return
 if(!menu.contains(e.target)||e.target.closest('#profileCard button'))menu.open=false
})
document.addEventListener('keydown',e=>{
 const menu=$('#profileMenu')
 if(e.key==='Escape'&&menu?.open){
  menu.open=false
  menu.querySelector('summary').focus()
 }
})
document.addEventListener('focusin',e=>{
 const menu=$('#profileMenu')
 if(menu?.open&&!menu.contains(e.target))menu.open=false
})

function profileImage(name,photo){
 if(photo)return '<img class="userPhoto" src="data:image/jpeg;base64,'+esc(photo)+'" alt="">'
 return esc(name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase())
}
function bindProfilePhoto(f,u){
 const picker=f.querySelector('[type=file]'),photo=f.elements.photo
 const upload=f.querySelector('[data-upload-photo]'),remove=f.querySelector('[data-clear-photo]')
 const save=f.querySelector('button.blue'),status=f.querySelector('[role=status]')
 function paint(){
  f.querySelector('.photoCircle').innerHTML=profileImage(f.elements.namedItem('name').value||u.display_name,photo.value)
  upload.textContent=photo.value?'Replace photo':'Upload photo'
  remove.hidden=!photo.value
 }
 paint()
 f.elements.namedItem('name').addEventListener('input',paint)
 upload.onclick=()=>picker.click()
 remove.onclick=()=>{photo.value='';status.textContent='';paint()}
 picker.onchange=async()=>{
  const file=picker.files[0]
  picker.value=''
  if(!file)return
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880){
   status.textContent='Choose a JPG, PNG or WebP file up to 5 MB.'
   return
  }
  save.disabled=upload.disabled=remove.disabled=true
  status.textContent='Preparing photo...'
  const src=new FileReader()
  try{
   const image=new Image()
   image.src=await new Promise((resolve,reject)=>{src.onload=()=>resolve(src.result);src.onerror=reject;src.readAsDataURL(file)})
   await image.decode()
   const canvas=document.createElement('canvas'),size=Math.min(image.naturalWidth,image.naturalHeight)
   canvas.width=canvas.height=160
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='#fff'
   ctx.fillRect(0,0,160,160)
   ctx.drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,160,160)
   photo.value=canvas.toDataURL('image/jpeg',.85).split(',')[1]
   paint()
   status.textContent=''
  }catch{status.textContent='Unable to read this image. Choose another photo.'}
  finally{save.disabled=upload.disabled=remove.disabled=false}
 }
}
