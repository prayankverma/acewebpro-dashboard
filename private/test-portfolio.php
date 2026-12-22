<?php
require __DIR__.'/portfolio.php';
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
