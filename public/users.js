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
 <div class="signBrand"><svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#061a37"/><path d="M7 30L18 9H23L34 30H27L20.5 16L13.5 30Z" fill="white"/><path d="M16 30L20.5 21L25 30Z" fill="#67d9d0"/></svg>AceWebPro</div>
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

function usersPage(){
 const {members,owner,mail,me}=account
 const fields='<label>Full name<input name=name maxlength=100 required></label><label>Email address<input name=email type=email maxlength=190 required></label>'
 const form=(op,title,content,action)=>`<form class="people" data-op="${op}"><h2>${title}</h2>${content}<button class=blue>${action}</button></form>`
 if(!owner)return form('claim','Register your administrator account','<p>Choose your email carefully. It will receive reset codes. Your current admin password will stop working once saved.</p><div class=fields>'+fields+'<label>Current admin password<input type=password name=password required autocomplete=current-password></label>'+newPass()+'</div>','Register owner')
 const smtp=form('smtp','Notification email','<p>notification@workspace.acewebpro.com · SMTP over TLS, port 465</p><p>'+(mail?'Configured. Replace only when rotating the mailbox password.':'Connect the mailbox to enable OTP, account recovery and notifications.')+'</p><label>Mailbox password<input name=secret type=password autocomplete=new-password required></label><p>A test email will be sent to '+esc(me.email)+' before saving.</p>','Send test and save')
 const add=form('addUser','Add user','<p>All members can view and export all businesses. Editors can also add and edit records. Only you can delete records and manage access.</p><div class=fields>'+fields+'<label>Access<select name=role><option value=viewer>Viewer</option><option value=editor>Editor</option></select></label></div><p>Users sign in by email OTP or set their first password using Forgot password. Adding a user sends no email.</p>','Add user')
 const list=table(['User','Email','Access','Status','Last login','Actions'],members.map((u,i)=>[esc(u.display_name),esc(u.email),esc(u.level_name),+u.enabled?'Active':'Disabled',+u.last_login?date(u.last_login*1000):'—',btn('Edit','editUser:'+i,'link')+(u.level_name==='owner'?'You':(+u.enabled?btn('Notify','notice:'+i,'link'):'')+btn(+u.enabled?'Disable':'Enable','toggle:'+i,'link'))]))
 return '<div class=peopleGrid>'+smtp+(mail?add:'')+'</div><div class=pad><h2>Team members ('+members.length+')</h2></div>'+list
}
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
 const fields=Object.fromEntries(new FormData(f))
 const msg=t=>{if(!mode)return notify(t);const box=f.querySelector('[role=status]');box.className='signError';box.textContent=t}
 if(fields.newPassword&&fields.newPassword!==fields.repeat)return msg('Passwords do not match.')
 delete fields.repeat
 authWait=true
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
 await accountRequest(mode==='password'?'login':'verifyCode',{...fields,email:authEmail})
 authEmail=''
 if(await api())go(account.owner?0:10)
 }
 }
 }catch(err){msg(err.message)}finally{authWait=false;f.querySelectorAll('button').forEach(b=>b.disabled=false)}
})
function editUser(i){
 const u=account.members[i],self=u.level_name==='owner'
 drawer.innerHTML=`<form class="people" data-op="editUser">
 <h2>${self?'Edit my account':'Edit user'}</h2>
 <input type=hidden name=original value="${esc(u.email)}">
 <input type=hidden name=version value="${Number(u.version_no)}">
 <label>Full name<input name=name required maxlength=100 value="${esc(u.display_name)}"></label>
 <label>Email address<input type=email name=email required maxlength=190 value="${esc(u.email)}"></label>
 <div id=emailChange hidden>
 <p>${self?'Use this new email next time you sign in. Your password stays the same.':'This clears the previous password. The member must use email OTP or Forgot password at the new address.'}</p>
 <label>Confirm new email<input type=email name=confirmEmail autocomplete=off maxlength=190></label>
 <label>Your owner password<input type=password name=currentPassword autocomplete=current-password></label>
 </div>
 ${self?'<input type=hidden name=role value=owner><p>Owner access is protected.</p>':'<label>Access<select name=role><option value=viewer>Viewer</option><option value=editor>Editor</option></select></label><p>Viewers can read and export all business records. Editors can also add and update them. Saving changes signs the member out.</p>'}
 ${btn('Cancel','close')} <button class=blue>Save changes</button></form>`
 const f=drawer.querySelector('form'),box=f.querySelector('#emailChange')
 f.elements.role.value=u.level_name
 const refresh=()=>{
  const changed=f.elements.email.value.trim().toLowerCase()!==u.email.toLowerCase()
  box.hidden=!changed
  box.querySelectorAll('input').forEach(el=>{el.required=changed;el.disabled=!changed;if(!changed)el.value=''})
 }
 f.elements.email.oninput=refresh;refresh()
 drawer.showModal();drawer.scrollTop=0
}

