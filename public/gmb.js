const reviewSteps=['Draft','Submitted','Under review','Rejected']
const proposedKey=k=>'proposed_'+k
const reviewKey=k=>'review_'+k
function reviewLabel(key){
 const [prefix,k]=key.split('_')
 if(contacts.includes(k)&&['proposed','review'].includes(prefix))
  return labels[k]+(prefix==='proposed'?' · Proposed':' · Change status')
}
function reviewState(d,k){
 return d[proposedKey(k)]?.trim()?d[reviewKey(k)]||'Draft':d[reviewKey(k)]==='Live'?'Live':''
}
function changeList(d){
 return contacts.filter(k=>reviewState(d,k)).map(k=>labels[k]+' · '+reviewState(d,k))
}
function listingContact(d){
 const fields=['gPhone','additional','gEmail','whatsapp'].filter(k=>d[k])
 return fields.length?'<div class="gContact">'+fields.map(k=>'<div>'+esc(labels[k])+': <b>'+esc(d[k])+'</b></div>').join('')+'</div>':'—'
}
function listingChanges(d){
 const changes=changeList(d)
 return changes.length?'<div class="gContact">'+changes.map(x=>'<div>'+esc(x)+'</div>').join('')+'</div>':'—'
}
function listingAddress(d){
 return d.gAddress||[d.city,d.state,d.postal,d.country].filter(Boolean).join(', ')
}
function proposalPanel(d){
 const readOnly=account?.me.role==='viewer'
 const cards=contacts.filter(k=>d[proposedKey(k)]!==undefined&&
  (d[proposedKey(k)]||d[reviewKey(k)]==='Draft'||d[reviewKey(k)]==='Live')).map(k=>{
  const state=reviewState(d,k)||'Draft',live=state==='Live'
  const value=esc(d[proposedKey(k)])
  return `<div class="gProposal"><b>${esc(labels[k])}</b>
   <p>Current · <span data-current="${k}">${esc(d[k]||'—')}</span></p>
   ${live?'<b class="pill green">Live</b>':`<div class="fields">
   <label>New value<input data-field="${proposedKey(k)}" value="${value}" autocomplete="off"></label>
   <label>Change status<select data-field="${reviewKey(k)}">${reviewSteps.map(s=>'<option '+(s===state?'selected':'')+'>'+s+'</option>').join('')}</select></label></div>`}
   ${readOnly?'':live?btn('New change','propose:'+k,'link'):btn('Confirm live','applyContact:'+k,'link')+btn('Discard','discardContact:'+k,'link')}
   </div>`
 }).join('')
 return `<section class="gReview"><h3>Contact changes</h3>
 <p>Track edits made on Google. Confirm live only after checking the listing. Save changes to update this dashboard.</p>
 ${readOnly?'':`<div class="gStart"><select aria-label="Contact field" id="contactChoice">${contacts.map(k=>'<option value="'+k+'">'+esc(labels[k])+'</option>').join('')}</select>${btn('Propose change','newContact','blue')}</div>`}
 <div id="proposals">${cards||'<p>No contact changes tracked.</p>'}</div></section>`
}
function updateProposal(op,k){
 if(account?.me.role==='viewer'||tab!==3||!draft)return
 if(op==='newContact')k=$('#contactChoice').value
 if(!contacts.includes(k))return
 const d=draft.data,v=proposedKey(k),s=reviewKey(k)
 if(op==='applyContact'){
  const next=(d[v]||'').trim()
  if(!next||next===d[k])return notify('Enter a different value first.')
  if(k==='gEmail'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next))return notify('Check the email address.')
  if(['gWeb','booking'].includes(k)&&(!url(next)||/^(?!https?:)[a-z]+:/i.test(next)))return notify('Check the website address.')
  if(!confirm('Have you verified this value on Google?\n'+labels[k]+': '+next+'\nSave changes to replace the current value in the dashboard.'))return
  d[k]=next;d[v]='';d[s]='Live'
  drawer.querySelector('[data-field="'+k+'"]').value=next
  compare()
 }else if(op==='discardContact'){
  d[v]='';d[s]=''
 }else if(!d[v]){
  d[v]='';d[s]='Draft'
 }
 drawer.querySelector('.gReview').outerHTML=proposalPanel(d)
 drawer.querySelector('[data-field="'+v+'"]')?.focus()
}
function checkProposals(d){
 for(const k of contacts){
  const v=proposedKey(k),s=reviewKey(k)
  if(reviewSteps.includes(d[s])&&!d[v]?.trim())throw Error('Enter a proposed '+labels[k]+' or discard the change.')
  if(d[v]&&d[v].trim()===d[k])throw Error('Proposed '+labels[k]+' matches the current value.')
 }
}
