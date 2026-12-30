const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',sheetNS=ns+'spreadsheetml/2006/main';
function columns(){return ['ID','Revision',...groups.flatMap(([title,fields])=>Object.values(fields).map(label=>title+' / '+label))]}
function letters(i){return (i>=26?letters(Math.floor(i/26)-1):'')+String.fromCharCode(65+i%26)}
function sectionWorkbook(grid){
 if(!grid||grid.section!==page||!grid.list.length)throw Error('No matching records to export.')
 const {list,headers,columns}=grid
 if(page===4)return auditExport(list)
 if(page===1){
  // Keep business profiles and saved GMB details separate.
  return reportData(list.map(item=>item.r),[0]).data
 }
 if(page===3){
  const {order}=grid.social
  return [['Company',...order.map(n=>n+' / '+labels[n+'_url'])],
   ...list.map(({r})=>[r.data.name,...order.map(n=>socialURL(r.data[n+'_url'],n)||r.data[n+'_url']||'')])]
 }
 if(![0,2,5,7,9,11].includes(page))throw Error('Open a tracker to export its records.')
 const order=[0,...columns]
 const pick=values=>order.map(i=>values[i]??'')
 return [pick(headers),...list.map(item=>{
  const values=gridValues(item)
  if(page===5||page===9){
   const i=page===5?2:4
   values[i]=values[i]?date(values[i]):''
  }
  if(page===7){
   const days=Math.round((Date.parse(item.end)-Date.parse(today()))/day)
   values[5]=Number.isFinite(days)?(days<0?-days+' days overdue':days===0?'Today':days+' days'):''
  }
  if(page===11&&values[8]!=null)values[8]=values[8].toFixed(2)+'%'
  return pick(values)
 })]
}
async function exportSection(){
 const title=pages[page]
 return downloadWorkbook(title,'Ace-'+title.replaceAll(' ','-')+'-'+today()+'.xlsx',sectionWorkbook(activeGrid))
}
async function exportBook(){
 let headers=columns(),values=[headers,...rows.map(r=>[r.id,r.rev,...Object.keys(labels).map(k=>r.data[k])])];
 return downloadWorkbook('Businesses','Ace-businesses-'+today()+'.xlsx',values)
}
async function downloadWorkbook(sheet,filename,values,asBlob=false){
 const headers=values[0]
 let zip=new JSZip(),xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
 relationships=(type,path)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+path+'"/></Relationships>';
 zip.file('[Content_Types].xml',xml+'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
 zip.file('_rels/.rels',xml+relationships('officeDocument','xl/workbook.xml'));
 zip.file('xl/workbook.xml',xml+'<workbook xmlns="'+sheetNS+'" xmlns:r="'+rel+'"><sheets><sheet name="'+esc(sheet)+'" sheetId="1" r:id="rId1"/></sheets></workbook>');
 zip.file('xl/_rels/workbook.xml.rels',xml+relationships('worksheet','worksheets/sheet1.xml'));

 let content=values.map((line,i)=>'<row r="'+(i+1)+'">'+line.map((x,j)=>'<c r="'+letters(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(x).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')+'</t></is></c>').join('')+'</row>').join('');
 zip.file('xl/worksheets/sheet1.xml',xml+'<worksheet xmlns="'+sheetNS+'"><sheetViews><sheetView workbookViewId="0"><pane xSplit="3" ySplit="1" topLeftCell="D2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+headers.length+'" width="38" customWidth="1"/></cols><sheetData>'+content+'</sheetData><autoFilter ref="A1:'+letters(headers.length-1)+values.length+'"/></worksheet>');
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'})
 if(asBlob)return blob
 let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function importSocialRows(headers,lines){
 const fields=new Map()
 for(const [network,group] of groups){
  if(nets.includes(network))for(const [key,label] of Object.entries(group))fields.set(network+' / '+label,key)
 }
 const keys=headers.slice(1).map(h=>fields.get(h))
 if(!keys.length||keys.includes(undefined)||new Set(keys).size!==keys.length)throw Error('Use the Social Media Tracker export with unique platform headers.')
 if(!lines.length||lines.length>500)throw Error('Import 1-500 rows at a time.')
 const normalize=name=>(name||'').trim().toLowerCase().replace(/\s+/g,' ')
 const seen=new Set(),items=[]
 for(const line of lines){
  if(line.slice(headers.length).some(Boolean))throw Error('Unexpected data beyond the last platform column.')
  const changes=[]
  keys.forEach((key,i)=>{
   let value=(line[i+1]||'').trim()
   if(!value)return
   if(key.endsWith('_Date')&&/^\d+$/.test(value))value=new Date((Number(value)-25569)*day).toISOString().slice(0,10)
   if(key.endsWith('_url')){
    const network=key.split('_')[0]
    value=socialURL(value,network)
    if(!value)throw Error('Check '+network+' profile URL for '+line[0])
   }
   changes.push([key,value])
  })
  if(!changes.length)continue
  const matches=rows.filter(r=>normalize(r.data.name)===normalize(line[0]))
  if(matches.length!==1||seen.has(matches[0].id))throw Error('Unknown or repeated company: '+(line[0]||'(blank)'))
  const record=structuredClone(matches[0])
  seen.add(record.id)
  const changed=[]
  for(const [key,value] of changes)if(record.data[key]!==value){record.data[key]=value;changed.push(key)}
  if(changed.length){valid(record.data,changed);items.push(record)}
 }
 if(!items.length)throw Error('No new social media details to import.')
 return items
}
function importAuditRows(headers,lines){
 if(account?.me.role==='viewer')throw Error('Viewer access is read-only.')
 const expected=auditExport([])[0]
 const legacy=expected.slice(0,expected.indexOf('Maps URL')+1)
 if(![expected,expected.slice(0,expected.indexOf('Revision')+1),legacy].some(h=>JSON.stringify(h)===JSON.stringify(headers)))
  throw Error('Use Export Excel in GMB Tracker and keep the original headers.')
 if(!lines.length||lines.length>500)throw Error('Import 1-500 profiles at a time.')
 const normalize=v=>String(v??'').trim().replace(/\s+/g,' ').toLowerCase()
 const seen=new Set(),items=[]
 for(const line of lines){
  const cell=title=>String(line[headers.indexOf(title)]??'').trim()
  const name=cell('Company'),id=cell('Business ID')
  if(line.slice(headers.length).some(Boolean))throw Error('Unexpected columns for '+name)
  const matches=rows.filter(r=>normalize(r.data.name)===normalize(name)&&(!id||r.id===id))
  if(!name||matches.length!==1||seen.has(matches[0].id))throw Error('Unknown or duplicate company: '+(name||'(blank)'))
  const source=matches[0]
  if(headers.includes('Revision')&&(!id||cell('Revision')!==String(source.rev)))
   throw Error('Missing ID or outdated revision for '+name+'. Export again.')
  seen.add(source.id)
  const record=structuredClone(source),d=record.data,review=auditParse(d.gAudit)
  const changed=[]
  let dirty=false
  function apply(k,value,original){
   if(!value||value===String(original??'').trim())return
   if(value.length>1200)throw Error('Value too long for '+name)
   d[k]=value;changed.push(k);dirty=true
  }
  for(const [k,label] of [['profile','Profile status'],['rating','Rating'],['reviews','Reviews']])apply(k,cell(label),d[k])
  for(const field of [...auditContacts,...auditList]){
   const [k,title,base]=field,contact=base!==undefined
   const before=auditStatus(source.data,review,field)
   const count=changed.length
   if(contact){
    apply(k,cell(title),d[k])
    const proposed=cell('Correct '+title)
    const businessValue=d[base]||(base==='website'?d.url:'')
    if(proposed!==businessValue||d['proposed_'+k])apply('proposed_'+k,proposed,auditTarget(source.data,k,base))
   }else if(k==='maps')apply(k,cell('Maps URL'),d[k])
   else if(auditValueFields.includes(field))apply(k,cell(title),d[k])
   const raw=cell(title+(contact?' status':' check'))
   const requested=raw?Object.keys(auditStates).find(key=>normalize(auditStates[key])===normalize(raw)):before
   const error=()=>Error(name+' / '+title+': check the value and status.')
   if(!requested)throw error()
   const edited=changed.length!==count
   if(!edited&&requested===before)continue
   let state=requested
   if(edited&&requested===before){
    const target=contact&&auditTarget(d,k,base)
    state=target&&d[k]&&normal(base,target)===normal(base,d[k])?'correct':'unchecked'
   }
   if(state==='submitted'&&contact&&!auditTarget(d,k,base))throw error()
   if(state==='missing'&&d[k]&&(contact||k==='maps'||auditValueFields.includes(field)))throw error()
   review[k]={state,since:today()}
   const effective=auditStatus(d,review,field)
   if(requested!==before&&effective!==state)throw error()
   review[k].state=effective
   dirty=true
  }
  if(!dirty)continue
  valid(d,changed)
  d.gAudit=JSON.stringify(review)
  d.checkedDate=today()
  d.gCheckedBy=account?.me.name||account?.me.email||'Preview'
  d.gReviewStamp=String(Date.now())
  items.push(record)
 }
 if(!items.length)throw Error('No new GMB details to import.')
 items.auditOnly=true
 return items
}
async function importBook(file){
 const tracker=page
 if(file.size>8000000)throw Error('Maximum file size is 8 MB');
 let zip=await JSZip.loadAsync(file),parse=async path=>{
 let entry=zip.file(path);if(!entry||entry._data.uncompressedSize>20000000)throw Error('Use a smaller Ace template workbook');
 let doc=new DOMParser().parseFromString(await entry.async('string'),'application/xml');if(doc.querySelector('parsererror')||doc.getElementsByTagNameNS('*','f').length)throw Error('Use valid cells with values only');return doc};
 const elements=(node,name)=>node.getElementsByTagNameNS('*',name)
 let strings=zip.file('xl/sharedStrings.xml')?[...elements(await parse('xl/sharedStrings.xml'),'si')].map(x=>x.textContent):[];
 let doc=await parse('xl/worksheets/sheet1.xml'),lines=[...elements(doc,'row')].map(row=>{
 let values=[];for(let cell of elements(row,'c')){
 let pos=cell.getAttribute('r').match(/^[A-Z]+/)[0],i=[...pos].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
 if(i>200)throw Error('Unexpected column');
 let v=elements(cell,'v')[0]?.textContent||'',type=cell.getAttribute('t');
 values[i]=type==='s'?strings[+v]:type==='inlineStr'?elements(cell,'is')[0]?.textContent:v}
 return values}).filter(x=>x.some(Boolean));
 const incoming=lines.shift()
 if(page!==tracker)throw Error('Reopen the tracker and import again.')
 if(tracker===4)return importAuditRows(incoming,lines)
 if(incoming?.[0]==='Company'){
  if(page!==3)throw Error('Open Social Media Tracker to import this file.')
  const updates=importSocialRows(incoming,lines)
  updates.socialOnly=true
  return updates
 }
 const expected=columns()
 // Ignore retired columns when importing an earlier workbook.
 const beforeTikTok=expected.slice(0,expected.indexOf('TikTok / Profile URL'))
 const prior=expected.slice(0,expected.indexOf('Search performance / Report date'))
 const legacy=[...prior]
 const offset=expected.indexOf('Original business details / Business notes')+1
 legacy.splice(offset,0,...['Next task','Task due date','Task status'].map(x=>'Original business details / '+x))
 if(JSON.stringify(incoming)===JSON.stringify(legacy))lines.forEach(row=>row.splice(offset,3))
 else if(JSON.stringify(incoming)!==JSON.stringify(beforeTikTok)&&JSON.stringify(incoming)!==JSON.stringify(prior)&&JSON.stringify(incoming)!==JSON.stringify(expected))throw Error('Use the exported template with its original headers.');
 if(!lines.length||lines.length>500)throw Error('Import 1–500 rows at a time.');
 let seen=new Set();
 return lines.map(([id,rev,...values])=>{
 let r=id?structuredClone(rows.find(x=>x.id===id)):newRow();
 if(!r||seen.has(r.id)||Number(rev||0)!==r.rev)throw Error('Unknown, repeated or outdated ID. Export again.');
 seen.add(r.id);Object.keys(labels).slice(0,incoming.length===legacy.length?prior.length-2:incoming.length-2).forEach((k,i)=>{if(apiManaged(k))return;let v=values[i]||'';if(k.endsWith('Date')&&/^\d+$/.test(v))v=new Date((Number(v)-25569)*day).toISOString().slice(0,10);r.data[k]=v});valid(r.data);return r})
}
