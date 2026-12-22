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
function gridValues({r,text,entry}){
 const d=r.data
 let values
 switch(page){
 case 0:values=[d.site,d.ga,d.gsc,d.gmb];break
 case 1:values=[d.phone,d.website,d.email,r.time];break
 case 2:values=[d.url,d.site,d.tech,expiry(d,'domainDate'),d.hostDate,d.ssl,d.ga,d.gsc];break
 case 3:values=nets.map(n=>d[n+'_status']);break
 case 4:values=[d.gPhone,d.gWeb,d.city||d.gAddress,d.gmb,d.rating];break
 case 5:values=[text,r.time];break
 case 7:{
 const domain=matched(d),end=expiry(d,'domainDate')
 values=[businessDomain(d),domain?'Hostinger':d.provider,domain?.status,end,end,d.host,d.hostDate,d.sslDate];break}
 case 8:values=[d.task,d.dueDate,d.stage];break
 case 9:values=[entry[0]==='companyLogo'?'Company logo':labels[entry[0]]||entry[0],entry[1],entry[2],entry[3],activityAuthor(entry[4],entry[3])];break
 }
 return [d.name,...values]
}
function gridLayout(heads,list){
 const prefs=gridPrefs(),sort=prefs['sort'+page],headers=[page===9?'Company name':'Company',...heads]
 const columns=gridOrder(heads,prefs['cols'+page]).map(h=>headers.indexOf(h))
 if(prefs.companies && ![8,9].includes(page)){
 const rank=new Map(prefs.companies.map((id,i)=>[id,i]))
 list.sort((a,b)=>(rank.get(a.r.id)??Infinity)-(rank.get(b.r.id)??Infinity))
 }
 const index=headers.indexOf(sort?.name)
 if(index>=0){
 const keys=new Map(list.map(item=>[item,gridValues(item)[index]]))
 list.sort((a,b)=>{
 const x=keys.get(a),y=keys.get(b),empty=v=>v==null||v===''
 if(empty(x)||empty(y))return Number(empty(x))-Number(empty(y))
 const delta=sort.name==='Rating'?Number(x)-Number(y):gridCollator.compare(x,y)
 return delta*sort.dir
 })
 }
 return {heads,headers,columns,index,sort}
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
 let mode=[8,9].includes(page)?1:0,drag=null
 const changed=[false,false]
 dlg.id='gridOrder'
 dlg.setAttribute('aria-label','Reorder table')
 document.body.append(dlg)
 dlg.onclose=()=>dlg.remove()
 function draw(focus,step){
 dlg.innerHTML='<h2>Reorder table</h2><div class="gridModes">'+
 ([8,9].includes(page)?'':'<button data-mode="0" aria-pressed="'+(!mode)+'">Companies</button>')+
 '<button data-mode="1" aria-pressed="'+!!mode+'">Columns</button></div>'+
 '<p>Drag rows or use the arrows. '+(mode?'For this table. Company and Action stay fixed.':'All companies across pages and trackers. Tasks and Activity keep their date order.')+' Saved in this browser.</p>'+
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
