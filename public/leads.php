<?php
declare(strict_types=1);

function leadSchema(PDO $p):void {
    $p->exec("CREATE TABLE IF NOT EXISTS ace_lead_keys (
        business CHAR(36) PRIMARY KEY, digest CHAR(64) NOT NULL UNIQUE)");
    $index=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?', INDEX lead_dates(stamp,business)':'';
    $p->exec("CREATE TABLE IF NOT EXISTS ace_leads (
        event_id CHAR(64) PRIMARY KEY, business CHAR(36) NOT NULL,
        stamp BIGINT NOT NULL, payload TEXT NOT NULL $index)");
    if(!$index)$p->exec('CREATE INDEX IF NOT EXISTS lead_dates ON ace_leads(stamp,business)');
}

function receiveLead(PDO $p,array $b,string $key):void {
    if(!preg_match('/^[a-f0-9]{64}$/D',$key)){http_response_code(401);exit;}
    $id=sqlRun($p,'SELECT k.business FROM ace_lead_keys k JOIN ace_business b ON b.id=k.business WHERE k.digest=?',[hash('sha256',$key)])->fetchColumn();
    if(!$id){http_response_code(401);exit;}
    limitAuth($p,'lead:'.$id,60,60);
    $event=$b['event']??'';
    $stamp=(int)($b['stamp']??0);
    if(!is_string($event)||!preg_match('/^[a-f0-9-]{36}$/D',$event)||$stamp<time()-604800||$stamp>time()+300)fail('Invalid event');
    $data=[];
    foreach(['name'=>200,'email'=>254,'phone'=>60,'message'=>5000,'service'=>250,'form'=>160,'source'=>500] as $field=>$max){
        $v=$b[$field]??'';
        if(!is_string($v))fail('Invalid field');
        $data[$field]=trim(substr(strip_tags($v),0,$max));
    }
    if($data['email']!==''&&!filter_var($data['email'],FILTER_VALIDATE_EMAIL))$data['email']='';
    if(!$data['phone']&&!$data['email']&&!$data['message'])fail('Check contact field mapping');
    $eventId=hash('sha256',$id.'|'.$event);
    $tail=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE event_id=event_id':'ON CONFLICT(event_id) DO NOTHING';
    sqlRun($p,"INSERT INTO ace_leads(event_id,business,stamp,payload) VALUES(?,?,?,?) $tail",
        [$eventId,$id,$stamp,json_encode($data,JSON_INVALID_UTF8_SUBSTITUTE|JSON_THROW_ON_ERROR)]);
    reply(['accepted'=>true]);
}

function leadDashboard(PDO $p,string $op,array $b):void {
    leadSchema($p);
    $id=(string)($b['business']??'');
    if($op==='leadKey'){
        if(!sqlRun($p,'SELECT 1 FROM ace_business WHERE id=?',[$id])->fetchColumn())fail('Select an existing company.');
        $p->beginTransaction();
        sqlRun($p,'DELETE FROM ace_lead_keys WHERE business=?',[$id]);
        $key='';
        if(empty($b['revoke'])){
            $key=bin2hex(random_bytes(32));
            sqlRun($p,'INSERT INTO ace_lead_keys(business,digest) VALUES(?,?)',[$id,hash('sha256',$key)]);
        }
        $p->commit();
        reply(['key'=>$key]);
    }
    $start=(int)($b['start']??0);$end=(int)($b['end']??0);
    if($start<=0||$end<=$start)fail('Check your date range.');
    $args=[$start,$end];
    $where=' FROM ace_leads WHERE stamp>=? AND stamp<?';
    if($id!==''){$where.=' AND business=?';$args[]=$id;}
    $counts=sqlRun($p,'SELECT business, COUNT(*) AS total'.$where.' GROUP BY business ORDER BY total DESC',$args)->fetchAll(PDO::FETCH_KEY_PAIR);
    $total=array_sum($counts);
    $size=max(1,min(100,(int)($b['size']??10)));
    $page=max(1,min((int)ceil($total/$size),(int)($b['page']??1)));
    $offset=($page-1)*$size;
    $list=sqlRun($p,'SELECT business, stamp, payload'.$where." ORDER BY stamp DESC,event_id DESC LIMIT $size OFFSET $offset",$args);
    $items=[];
    foreach($list as $r)$items[]=['business'=>$r['business'],'stamp'=>(int)$r['stamp']]+json_decode($r['payload'],true);
    reply(['counts'=>(object)$counts,'items'=>$items,'total'=>$total,'page'=>$page,
        'connected'=>$p->query('SELECT k.business FROM ace_lead_keys k JOIN ace_business b ON b.id=k.business')->fetchAll(PDO::FETCH_COLUMN)]);
}
