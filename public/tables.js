// Owner confirmed authorship of previously unattributed edits up to this date.
function isConfirmedHistory(t){return t>0 && t<=1797941236091}
function activityAuthor(actor,t){return actor||(isConfirmedHistory(t)?'Prayank Verma':'Not recorded')}
const gridCollator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
const gridKey=()=> 'aceGrid2:'+ (account?.me?.email||'preview')
function gridPrefs(){
 try{return JSON.parse(localStorage.getItem(gridKey()))||{}}catch{return {}}
}
function storeGrid(prefs){
 try{localStorage.setItem(gridKey(),JSON.stringify(prefs));return true}
 catch{notify('Browser storage is unavailable. Order could not be saved.');return false}
}
function gridOrder(keys,preferred=[]){
 const rank=new Map(preferred.map((key,i)=>[key,i]))
 return [...keys].sort((a,b)=>(rank.get(a)??Infinity)-(rank.get(b)??Infinity))
}
function gridValues({r,text,entry,name,state,registered,end}){
 const d=r.data
 let values
 switch(page){
 case 0:values=[d.site,d.ga,d.gsc,gbpDisplay(r).gmb];break
 case 1:values=[d.phone,d.website,d.email,r.time];break
 case 2:values=[d.url||d.website,d.site,d.tech,expiry(d,'domainDate'),d.hostDate,d.ssl,d.ga,d.gsc];break
 case 3:values=nets.map(n=>socialURL(d[n+'_url'],n));break
 case 4:values=gbpValues(r);break
 case 5:values=[text,r.time];break
 case 7:values=[name,state,registered,end,end];break

 case 11:values=[d.url||d.website,scResult(r),d.gsc,d.scMap,d.scDate,d.scClicks,d.scViews,searchCtr(d),d.scPosition===''?null:Number(d.scPosition)||null];break
 case 9:values=[domainLabel(entry[0]),auditActivity(entry[0],entry[1]),auditActivity(entry[0],entry[2]),entry[3],activityAuthor(entry[4],entry[3])];break
 }
 return [d.name,...values]
}
function gridLayout(heads,list){
 const prefs=gridPrefs(),sort=prefs['sort'+page],headers=[page===9?'Company name':'Company',...heads]
 const columns=gridOrder(heads,prefs['cols'+page]).map(h=>headers.indexOf(h))
 if(prefs.companies && page!==9){
 const rank=new Map(prefs.companies.map((id,i)=>[id,i]))
 list.sort((a,b)=>(rank.get(a.r.id)??Infinity)-(rank.get(b.r.id)??Infinity))
 }
 const index=headers.indexOf(sort?.name)
 if(index>=0){
 const keys=new Map(list.map(item=>[item,gridValues(item)[index]]))
 list.sort((a,b)=>{
 const x=keys.get(a),y=keys.get(b),empty=v=>v==null||v===''
 if(empty(x)||empty(y))return Number(empty(x))-Number(empty(y))
 const delta=['Rating','CTR','Avg. position'].includes(sort.name)?Number(x)-Number(y):gridCollator.compare(x,y)
 return delta*sort.dir
 })
 }
 return {heads,headers,columns,index,sort,list,section:page}
}
function gridTable({columns,headers,index,sort},body){
 const order=[0,...columns]
 const titles=order.map(i=>{
 const active=index===i,asc=active&&sort.dir===1
 return '<th scope="col"'+(active?' aria-sort="'+(asc?'ascending':'descending')+'"':'')+'>'+
 btn(esc(headers[i])+' <span aria-hidden="true">'+(active?(asc?'↑':'↓'):'↕')+'</span>','gridSort:'+i,'gridSort')+'</th>'
 })
 const lines=body.map(line=>'<tr>'+[...order,headers.length].map(i=>'<td>'+line[i]+'</td>').join('')+'</tr>')
 return '<div class="scroll gridScroll"><table><thead><tr>'+titles.join('')+'<th scope="col">Action</th></tr></thead><tbody>'+lines.join('')+'</tbody></table></div>'
}
function changeSort(i){
 const p=gridPrefs(),key='sort'+page,name=activeGrid.headers[i],prev=p[key]
 p[key]=prev?.name!==name?{name,dir:1}:prev.dir===1?{name,dir:-1}:null
 if(storeGrid(p)){num=1;render();$('#panel [data-a="gridSort:'+i+'"]')?.focus()}
}
let activeGrid
function reorderGrid(){
 const dlg=document.createElement('dialog'),p=gridPrefs(),key='cols'+page
 const byId=new Map(rows.map(r=>[r.id,r]))
 const base=[[...byId.keys()],activeGrid.heads]
 const sets=[gridOrder(base[0],p.companies),gridOrder(base[1],p[key])]
 let mode=page===9?1:0,drag=null
 const changed=[false,false]
 dlg.id='gridOrder'
 dlg.setAttribute('aria-label','Reorder table')
 document.body.append(dlg)
 dlg.onclose=()=>dlg.remove()
 function draw(focus,step){
 dlg.innerHTML='<h2>Reorder table</h2><div class="gridModes">'+
 (page===9?'':'<button data-mode="0" aria-pressed="'+(!mode)+'">Companies</button>')+
 '<button data-mode="1" aria-pressed="'+!!mode+'">Columns</button></div>'+
 '<p>Drag rows or use the arrows. '+(mode?'For this table. Company and Action stay fixed.':'All companies across pages and trackers. Activity keeps their date order.')+' Saved in this browser.</p>'+
 '<ol>'+sets[mode].map((id,i)=>{
 const title=esc(mode?id:byId.get(id).data.name)
 return '<li draggable="true" data-pos="'+i+'"><span aria-hidden="true">⠿</span><strong>'+title+'</strong>'+
 [-1,1].map(step=>'<button data-step="'+step+'" aria-label="Move '+title+(step<0?' up':' down')+'" '+(sets[mode][i+step]===undefined?'disabled':'')+'>'+(step<0?'↑':'↓')+'</button>').join('')+'</li>'
 }).join('')+'</ol><div class="gridFoot"><button data-do="reset">Reset order</button><button data-do="cancel">Cancel</button><button data-do="save" class="blue">Save order</button></div>'
 if(focus!==undefined)dlg.querySelector('[data-pos="'+focus+'"] button[data-step="'+step+'"]:enabled')?.focus()
 }
 function move(from,to){
 const items=sets[mode]
 if(from===null||from===to||items[to]===undefined)return
 items.splice(to,0,items.splice(from,1)[0]);changed[mode]=true;const step=Math.sign(to-from);draw(to,items[to+step]===undefined?-step:step)
 }
 dlg.ondragstart=e=>{drag=Number(e.target.closest('li').dataset.pos);e.dataTransfer.setData('text/plain',String(drag))}
 dlg.ondragover=e=>{if(drag!==null)e.preventDefault()}
 dlg.ondragend=()=>{drag=null}
 dlg.ondrop=e=>{e.preventDefault();const row=e.target.closest('li');if(row)move(drag,+row.dataset.pos);drag=null}
 dlg.onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 const a=b.dataset
 if(a.mode!==undefined){mode=+a.mode;draw()}
 if(a.step){const i=+b.closest('li').dataset.pos;move(i,i+Number(a.step))}
 if(a.do==='cancel')dlg.close()
 if(a.do==='reset'){sets[mode]=[...base[mode]];changed[mode]='reset';draw()}
 if(a.do==='save'){
 if(changed[0]){
 p.companies=changed[0]==='reset'?null:sets[0]
 for(const n of [0,1,2,3,4,5,7])delete p['sort'+n]
 }
 if(changed[1]==='reset')delete p['sort'+page]
 if(changed[1])p[key]=changed[1]==='reset'?null:sets[1]
 if(storeGrid(p)){dlg.close();num=1;render();notify('Order saved in this browser')}
 }
 }
 draw();dlg.showModal()
}

function tablePager(total,size,max,choice,key="main",numCurrent=num,unit="records"){
 const presets=page===13?[4,6,8,10,20,50,100]:[5,6,10,20,25,50,100]
 const custom=choice!=='all'&&!presets.includes(choice)
 const options=[...presets,...(page===14?[]:['all']),'custom'].map(v=>'<option value="'+v+'" '+(v===(custom?'custom':choice)?'selected':'')+'>'+(v==='all'?'All':v==='custom'?'Custom':v)+'</option>').join('')
 const control=(target,label,text)=>'<button type="button" aria-label="'+label+'" data-page-to="'+target+'" '+(target<1||target>max?'disabled':'')+'>'+text+'</button>'
 const start=Math.max(1,Math.min(numCurrent-2,max-4))
 let numbers=''
 for(let i=start;i<=Math.min(max,start+4);i++)numbers+='<button type="button" data-page-to="'+i+'" aria-label="Page '+i+'" '+(i===numCurrent?'aria-current="page"':'')+'>'+i+'</button>'
 return '<div class="bottom smPages" role="navigation" aria-label="'+esc(unit)+' pagination" data-pager="'+esc(key)+'" data-unit="'+esc(unit)+'">'+
 '<span aria-live="polite">Showing '+(total?(numCurrent-1)*size+1:0)+'–'+Math.min(numCurrent*size,total)+' of '+total+' '+esc(unit)+'</span>'+
 '<label>Rows per page <select data-size-picker>'+options+'</select></label>'+
 '<form data-custom-size '+(custom?'':'hidden')+'><input type="number" aria-label="Custom rows per page" min="1" max="'+(page===14?100:500)+'" required value="'+size+'"><button>Apply</button></form>'+
 '<div class="smNumbers">'+control(numCurrent===1?0:1,'First page','«')+control(numCurrent-1,'Previous page','‹')+numbers+control(numCurrent+1,'Next page','›')+control(numCurrent===max?max+1:max,'Last page','»')+'</div>'+
 '<form data-jump><label>Page <input type="number" min="1" max="'+max+'" required value="'+numCurrent+'"> of '+max+'</label><button>Go</button></form></div>'
}
function tableUnit(){
 return ({0:'businesses',2:'websites',3:'businesses',4:'businesses',5:'reminders',7:'domains',9:'changes',11:'websites'})[page]||'records'
}
const temporarySizes=new Map()
function tableSizeKey(key){
 const user=account?.me?.email||'preview'
 return page===3&&key==='main'?'aceSocialRows:'+user:'aceRows:'+user+':'+page+':'+key
}
function tableSize(key='main'){
 const storageKey=tableSizeKey(key)
 let value=temporarySizes.get(storageKey)
 try{value??=localStorage.getItem(storageKey)}catch{}
 if(value==='all')return value
 if(Number.isInteger(+value)&&+value>=1&&+value<=500)return +value
 return page===13?4:page===3?6:pref.size
}
function updateTablePage(pager,target,choice){
 const key=pager.dataset.pager
 if(choice!==undefined){
  const storageKey=tableSizeKey(key)
  temporarySizes.set(storageKey,choice)
  try{localStorage.setItem(storageKey,String(choice))}catch{notify('Page size saved for this session only.')}
 }
 if(key==='main'){
  num=target
  render()
  return
 }
 // Keep the surrounding form, draft and other tables intact.
 const scroll=pager.previousElementSibling,lines=scroll.querySelectorAll('tbody tr')
 const value=tableSize(key),size=value==='all'?Math.max(1,lines.length):value
 const max=Math.max(1,Math.ceil(lines.length/size))
 const current=Math.max(1,Math.min(max,target))
 lines.forEach((line,i)=>{line.hidden=i<(current-1)*size||i>=current*size})
 scroll.scrollTop=0
 pager.outerHTML=tablePager(lines.length,size,max,value,key,current,pager.dataset.unit)
}
document.addEventListener('click',event=>{
 const control=event.target.closest('[data-page-to]')
 if(control&&!control.disabled)updateTablePage(control.closest('[data-pager]'),Number(control.dataset.pageTo))
})
document.addEventListener('change',event=>{
 const picker=event.target
 if(!picker.matches('[data-size-picker]'))return
 const pager=picker.closest('[data-pager]')
 if(picker.value==='custom'){
  const form=pager.querySelector('[data-custom-size]')
  form.hidden=false
  form.querySelector('input').select()
  return
 }
 updateTablePage(pager,1,picker.value==='all'?'all':Number(picker.value))
})
document.addEventListener('submit',event=>{
 const form=event.target
 if(!form.matches('[data-custom-size],[data-jump]'))return
 event.preventDefault()
 const pager=form.closest('[data-pager]'),value=form.querySelector('input').valueAsNumber
 if(!form.checkValidity())return
 if(form.matches('[data-custom-size]'))updateTablePage(pager,1,value)
 else updateTablePage(pager,value)
})
