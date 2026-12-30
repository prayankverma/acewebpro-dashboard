<?php
require __DIR__.'/portfolio.php';
$details=domainDetails(['registered_at'=>'2020-02-29T12:00:00Z','updated_at'=>'2026-04-31',
    'domain_contacts'=>['owner'=>'private'],'name_servers'=>['ns1'=>'ns.example.com','ns2'=>null],
    'is_locked'=>false,'is_privacy_protected'=>true,'contact_verification'=>['email'=>['status'=>'verified']]]);
if($details!==['registered'=>'2020-02-29','updated'=>'','servers'=>'ns.example.com','locked'=>false,
    'privacy'=>true,'verification'=>'Email Verified']) throw new Exception('Domain detail mapping failed.');
$rows=portfolioParse([
 ['type'=>'free_domain','domain'=>null],
 ['type'=>'domain','domain'=>'Example.COM','status'=>'active','expires_at'=>'2027-05-24T10:00:00Z'],
 ['domain'=>'other.example','status'=>'pending_verification','expires_at'=>null]
]);
if(count($rows)!==2 || $rows[0]['domain']!=='example.com' || $rows[0]['expiry']!=='2027-05-24'||$rows[1]['expiry']!=='') throw new Exception('Domain mapping failed.');
try {portfolioParse([['domain'=>'example.com','expires_at'=>'2027-02-30']]);throw new Exception('Invalid date accepted');}
catch(PortfolioError $e){}
$db=new PDO('sqlite::memory:');
if(portfolio($db)['domains']!==[] || !portfolio($db,'dailyOn')['daily'] || portfolio($db,'dailyOff')['daily']) throw new Exception('Cache setup failed.');
echo "Portfolio tests passed.\n";
