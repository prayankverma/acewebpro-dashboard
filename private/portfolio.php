<?php
declare(strict_types=1);
final class PortfolioError extends RuntimeException {}

function portfolioParse(array $items): array {
    if (!array_is_list($items)) throw new PortfolioError('Unexpected portfolio format.');
    $domains=[];
    foreach($items as $item){
        if(!is_array($item)) throw new PortfolioError('Invalid portfolio entry.');
        if(($item['type']??'domain')!=='domain') continue;
        $name=strtolower(rtrim((string)($item['domain']??''),'.'));
        if(!str_contains($name,'.') || !filter_var($name,FILTER_VALIDATE_DOMAIN,FILTER_FLAG_HOSTNAME))
            throw new PortfolioError('Unexpected domain name. Previous snapshot retained.');
        $date=substr((string)($item['expires_at']??''),0,10);
        if($date!=='' && (!preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D',$date,$m)||!checkdate((int)$m[2],(int)$m[3],(int)$m[1])))
            throw new PortfolioError('Unexpected expiry date. Previous snapshot retained.');
        $domains[$name]=['domain'=>$name,'expiry'=>$date,'status'=>substr((string)($item['status']??'unknown'),0,60),
            'id'=>(string)($item['id']??''),'verification'=>(string)($item['verification']['type']??'')];
    }
    ksort($domains);
    return array_values($domains);
}

function domainDetails(array $data): array {
    $dates=[];
    foreach(['registered'=>'registered_at','updated'=>'updated_at'] as $key=>$field){
        $date=substr((string)($data[$field]??''),0,10);
        $dates[$key]=preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$date,$m)&&checkdate((int)$m[2],(int)$m[3],(int)$m[1])?$date:'';
    }
    $checks=[];
    foreach(['email'=>'Email','phone'=>'Phone','contact_name'=>'Contact name'] as $key=>$label){
        $status=$data['contact_verification'][$key]['status']??null;
        if(is_string($status)&&$status!=='')$checks[]=$label.' '.ucfirst($status);
    }
    $servers=array_filter((array)($data['name_servers']??[]),'is_string');
    $result=$dates+['servers'=>implode(', ',array_filter($servers)),
        'locked'=>is_bool($data['is_locked']??null)?$data['is_locked']:null,
        'privacy'=>is_bool($data['is_privacy_protected']??null)?$data['is_privacy_protected']:null];
    if($checks)$result['verification']=implode(', ',$checks);
    return $result;
}

// Keep only display fields. Never cache registrant contact data.
function enrichDomains(array $rows,string $token,array $previous): array {
    $old=array_column($previous,null,'domain');
    $deadline=microtime(true)+14;
    $queue=[];
    foreach($rows as $i=>$row){
        $cached=$old[$row['domain']]??[];
        if(($cached['id']??null)===$row['id']&&isset($cached['details'])){
            $rows[$i]['details']=$cached['details'];
            $rows[$i]['checked']=$cached['checked']??0;
        }
        $rows[$i]['stale']=true;
        $queue[$i]=$rows[$i]['checked']??0;
    }
    asort($queue);
    if(!function_exists('curl_multi_init'))return $rows;
    foreach(array_chunk(array_keys($queue),4) as $batch){
        if(microtime(true)>=$deadline)break;
        $multi=curl_multi_init();
        $handles=[];
        foreach($batch as $i){
            $ch=curl_init('https://developers.hostinger.com/api/domains/v1/portfolio/'.rawurlencode($rows[$i]['domain']));
            curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>3,
                CURLOPT_TIMEOUT_MS=>max(100,min(5000,(int)(1000*($deadline-microtime(true))))),
                CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$token,'Accept: application/json']]);
            $handles[$i]=$ch;
            curl_multi_add_handle($multi,$ch);
        }
        do{
            $code=curl_multi_exec($multi,$active);
            if($active&&curl_multi_select($multi,0.5)===-1)usleep(10000);
        }while($active&&$code===CURLM_OK&&microtime(true)<$deadline);
        $limited=false;
        foreach($handles as $i=>$ch){
            $http=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
            if($http===429)$limited=true;
            $data=json_decode((string)curl_multi_getcontent($ch),true);
            if($http===200&&is_array($data)&&strtolower((string)($data['domain']??''))===$rows[$i]['domain']){
                $rows[$i]['details']=domainDetails($data);
                $rows[$i]['checked']=time();
                $rows[$i]['stale']=false;
            }
            curl_multi_remove_handle($multi,$ch);
        }
        curl_multi_close($multi);
        if($limited)break;
    }
    return $rows;
}

function portfolioFetch(?array $previous=null): array {
    $token=trim((string)getenv('ACE_HOSTINGER_TOKEN'));
    if(!$token || preg_match('/[[:cntrl:]\s]/',$token)) throw new PortfolioError('Configure a valid server token first.');
    if(!function_exists('curl_init')) throw new PortfolioError('Enable PHP cURL and restart PHP.');
    $ch=curl_init('https://developers.hostinger.com/api/domains/v1/portfolio');
    curl_setopt_array($ch,[CURLOPT_HTTPGET=>true,CURLOPT_RETURNTRANSFER=>true,
        CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>18,
        CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,
        CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$token,'Accept: application/json']]);
    $body=curl_exec($ch);
    $code=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
    if($body===false) throw new PortfolioError('Could not reach Hostinger. Check connectivity and PHP CA certificates.');
    if($code!==200) throw new PortfolioError(match($code){
        401,403=>'Hostinger rejected access. Check the token and its expiry.',
        429=>'Hostinger rate limit reached. Try again later.',
        default=>'Hostinger returned HTTP '.$code.'.'
    });
    $items=json_decode($body,true);
    if(!is_array($items)||!str_starts_with(ltrim($body),'[')) throw new PortfolioError('Unexpected response. Previous snapshot retained.');
    $rows=portfolioParse($items);
    return $previous===null?$rows:enrichDomains($rows,$token,$previous);
}

function portfolio(PDO $db,string $op='read'): array {
    $db->exec("CREATE TABLE IF NOT EXISTS ace_portfolio (id INT PRIMARY KEY, snapshot MEDIUMTEXT NOT NULL, synced BIGINT DEFAULT 0, attempted BIGINT DEFAULT 0, problem VARCHAR(255) DEFAULT '', daily INT DEFAULT 0)");
    $db->exec("INSERT INTO ace_portfolio(id,snapshot) VALUES(1,'[]') ON ".($db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'DUPLICATE KEY UPDATE id=1':'CONFLICT(id) DO NOTHING'));
    if(in_array($op,['dailyOn','dailyOff'],true))
        $db->exec('UPDATE ace_portfolio SET daily='.($op==='dailyOn'?1:0).' WHERE id=1');
    $r=$db->query('SELECT * FROM ace_portfolio WHERE id=1')->fetch(PDO::FETCH_ASSOC);
    $configured=(bool)getenv('ACE_HOSTINGER_TOKEN');
    $now=time();
    if($op==='due' && $configured && $r['daily'] && $now-$r['synced']>=86400 && $now-$r['attempted']>=3600) $op='sync';
    if($op==='sync'){
        $lock=$db->prepare('UPDATE ace_portfolio SET attempted=? WHERE id=1 AND attempted<=?');
        $lock->execute([$now,$now-20]);
        if(!$lock->rowCount()) throw new PortfolioError('Sync attempted recently. Wait 20 seconds.');
        try {
            $json=json_encode(portfolioFetch(json_decode($r['snapshot'],true)?:[]),JSON_THROW_ON_ERROR);
            $db->prepare("UPDATE ace_portfolio SET snapshot=?, synced=?, problem='' WHERE id=1")->execute([$json,$now]);
        }catch(PortfolioError $e){
            $db->prepare('UPDATE ace_portfolio SET problem=? WHERE id=1')->execute([$e->getMessage()]);
        }
        return portfolio($db);
    }
    return ['configured'=>$configured,'domains'=>json_decode($r['snapshot'],true),'synced'=>(int)$r['synced']*1000,
        'daily'=>(bool)$r['daily'],'error'=>$r['problem']];
}
