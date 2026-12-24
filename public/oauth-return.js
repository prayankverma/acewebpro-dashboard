'use strict'
;(async()=>{
 const args=new URLSearchParams(location.search)
 history.replaceState(null,'',location.pathname)
 let status='cancelled'
 if(args.has('code')&&args.has('state')){
  status='failed'
  try{
   const r=await fetch('index.php?api',{method:'POST',headers:{'X-Ace':'1','Content-Type':'application/json'},
    body:JSON.stringify({op:'scOAuthFinish',code:args.get('code'),state:args.get('state')})})
   if(r.ok&&(await r.json()).connected===true)status='connected'
  }catch{}
 }
 location.replace('./#'+(args.get('state')?.startsWith('gbp-')?'gbp':args.get('state')?.startsWith('ga-')?'analytics':'search-console')+'-'+status)
})()
