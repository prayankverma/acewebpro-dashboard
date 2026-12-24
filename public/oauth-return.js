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
   if(r.ok){
    const data=await r.json()
    if(data.connected===true)status='connected'
    else if(args.get('state').startsWith('gbp-')){
     if(data.login)status='session'
     else if(['disabled','quota','forbidden','permission','unavailable','refresh','storage','exchange','session'].includes(data.reason))status=data.reason
    }
   }
  }catch{}
 }
 location.replace('./#'+(args.get('state')?.startsWith('gbp-')?'gbp':args.get('state')?.startsWith('ga-')?'analytics':'search-console')+'-'+status)
})()
