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
function signForm(mode='password',message=''){
 const setup=!authState.ownerSet, reset=mode.startsWith('reset'),verify=mode.endsWith('Code')
 const title=setup?'Administrator sign-in':reset?'Reset password':verify?'Enter your code':'Sign in'
 const email='<label>Email address<input name=email type=email autocomplete=username required value="'+esc(authEmail)+'"></label>'
 const code='<label>Verification code<input name=code required inputmode=numeric pattern="[0-9]{6}" maxlength=6 autocomplete=one-time-code placeholder="6 digits"></label>'
 const password='<label>Password<input name=password type=password autocomplete=current-password required></label>'
 const switchTo=(m,label)=>btn(label,'auth:'+m,'link')
 login.innerHTML=`<form data-mode="${mode}"><strong><i>A</i>AceWebPro</strong><h2>${title}</h2>
 ${setup?'<p>Use your existing admin password. Register your email in Users after signing in.</p>':verify?'<p>'+esc(authEmail)+'</p>':email}
 ${setup||mode==='password'?password:verify?code+(reset?newPass():''):''}
 <p role="status">${esc(message)}</p><button class=blue>${setup||mode==='password'?'Sign in':verify?reset?'Save new password':'Verify and sign in':'Send email code'}</button>
 ${setup?'':mode==='password'?switchTo('otp','Sign in with email OTP')+switchTo('reset','Forgot password?'):switchTo('password','Back to password sign-in')+(verify?switchTo(reset?'reset':'otp','Request another code'):'')}</form>`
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
 const msg=t=>mode?login.querySelector('[role=status]').textContent=t:notify(t)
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
 authEmail=fields.email||authEmail
 if(mode==='otp'||mode==='reset'){
 await accountRequest('requestCode',{email:authEmail,purpose:mode==='reset'?'reset':'login'})
 signForm(mode+'Code','If your account is active, a code will arrive by email. It expires in 10 minutes.')
 }else if(mode==='resetCode'){
 await accountRequest('resetPassword',{...fields,email:authEmail})
 signForm('password','Password updated. Sign in with your new password.')
 }else{
 await accountRequest(mode==='password'?'login':'verifyCode',{...fields,email:authEmail})
 login.innerHTML='';authEmail=''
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

