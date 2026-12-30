<?php
declare(strict_types=1);

function leadSchema(PDO $p):void {
    $p->exec("CREATE TABLE IF NOT EXISTS ace_lead_keys (
        business CHAR(36) PRIMARY KEY, digest CHAR(64) NOT NULL UNIQUE)");
    $index=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?', INDEX lead_dates(stamp,business)':'';
    $p->exec("CREATE TABLE IF NOT EXISTS ace_leads (
        event_id CHAR(64) PRIMARY KEY, business CHAR(36) NOT NULL,
        stamp BIGINT NOT NULL, payload TEXT NOT NULL $index)");
    $p->exec("CREATE TABLE IF NOT EXISTS ace_lead_marks (
        event_id CHAR(64) PRIMARY KEY, important INT NOT NULL DEFAULT 0, spam INT NOT NULL DEFAULT 0)");
    $p->exec("CREATE TABLE IF NOT EXISTS ace_lead_trash (event_id CHAR(64) PRIMARY KEY)");
    if(!$index)$p->exec('CREATE INDEX IF NOT EXISTS lead_dates ON ace_leads(stamp,business)');
}

function leadAlertSchema(PDO $p):void {
    $seq=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'BIGINT AUTO_INCREMENT PRIMARY KEY':'INTEGER PRIMARY KEY AUTOINCREMENT';
    $p->exec("CREATE TABLE IF NOT EXISTS ace_lead_alerts (seq $seq, event_id CHAR(64) NOT NULL UNIQUE)");
}

function receiveLead(PDO $p,array $b,string $key):void {
    if(!preg_match('/^[a-f0-9]{64}$/D',$key)){http_response_code(401);exit;}
    $id=sqlRun($p,'SELECT k.business FROM ace_lead_keys k JOIN ace_business b ON b.id=k.business WHERE k.digest=?',[hash('sha256',$key)])->fetchColumn();
    if(!$id){http_response_code(401);exit;}
    limitAuth($p,'lead:'.$id,60,60);
    $event=$b['event']??'';
    $stamp=(int)($b['stamp']??0);
    $replay=isset($b['saved_stamp'])&&($b['plugin']??'')==='MetForm';
    $eventPattern=$replay?'/^saved-[a-f0-9]{36}$/D':'/^[a-f0-9-]{36}$/D';
    if(!is_string($event)||!preg_match($eventPattern,$event)||$stamp<time()-604800||$stamp>time()+300)fail('Invalid event');
    $data=[];
    foreach(['name'=>200,'email'=>254,'phone'=>60,'message'=>65000,'service'=>250,'form'=>160,'source'=>500] as $field=>$max){
        $v=$b[$field]??'';
        if(!is_string($v))fail('Invalid field');
        $data[$field]=trim(substr(strip_tags($v),0,$max));
    }
    if($data['email']!==''&&!filter_var($data['email'],FILTER_VALIDATE_EMAIL))$data['email']='';
    $data['plugin']=($b['plugin']??'')==='MetForm'?'MetForm':'';
    $data['extra']=[];
    foreach((array)($b['extra']??[]) as $label=>$value){
        if(!is_string($value)||trim($value)==='')continue;
        $label=trim(strip_tags((string)$label));
        if($label===''||preg_match('/password|passwd|passcode|secret|token|nonce|captcha|creditcard|cardnumber|payment|cvv|iban|bankaccount|signature|upload|attachment|medical|diagnosis|passport|ssn|^pin$|^otp$/i',preg_replace('/[^a-z0-9]/i','',$label)))continue;
        $data['extra'][substr($label,0,400)]=trim(strip_tags($value));
    }
    if(($b['form_answers']??false)===true && $data['extra'])$data['form_answers']=true;
    if(!$data['phone']&&!$data['email']&&!$data['message']&&!$data['extra'])fail('Check contact field mapping');
    $eventId=hash('sha256',$id.'|'.$event);
    if($replay){
        $stamp=(int)$b['saved_stamp'];
        if($stamp<946684800||$stamp>time()+300||!$data['form'])fail('Invalid saved entry');
        $data['saved_event']=$eventId;
        // Preserve the original event ID so important/spam marks stay attached.
        $matches=[];
        foreach(sqlRun($p,'SELECT event_id,payload FROM ace_leads WHERE business=? AND stamp BETWEEN ? AND ?',[$id,$stamp-120,$stamp+120]) as $row){
            $old=json_decode($row['payload'],true);
            if(!is_array($old))continue;
            if(($old['saved_event']??'')===$eventId){$matches=[$row['event_id']=>$row['payload']];break;}
            if(isset($old['saved_event'])||($old['plugin']??'')!=='MetForm'||($old['form']??'')!==$data['form'])continue;
            $same=0;
            foreach(['email','phone','message','name'] as $key){
                if(($old[$key]??'')===''||$data[$key]==='')continue;
                if($old[$key]!==$data[$key])continue 2;
                $same++;
            }
            if($same>=2&&(($data['email']!==''&&$data['email']===($old['email']??''))||($data['phone']!==''&&$data['phone']===($old['phone']??''))))$matches[$row['event_id']]=$row['payload'];
        }
        if(count($matches)>1)fail('Multiple matching entries');
        if($matches){
            $eventId=key($matches);
            $old=json_decode($matches[$eventId],true);
            foreach(['name','email','phone','message','service'] as $key)if($data[$key]==='')$data[$key]=$old[$key]??'';
            $data['source']=$old['source']??$data['source'];
            $data['extra']+=($old['extra']??[]);
            if(!empty($old['form_answers']))$data['form_answers']=true;
        }
    }
    $payload=json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_INVALID_UTF8_SUBSTITUTE|JSON_THROW_ON_ERROR);
    if(strlen($payload)>65000)fail('Entry too large');
    if($replay&&$matches){
        sqlRun($p,'UPDATE ace_leads SET payload=? WHERE business=? AND event_id=? AND payload=?',[$payload,$id,$eventId,$matches[$eventId]]);
        $stored=sqlRun($p,'SELECT payload FROM ace_leads WHERE business=? AND event_id=?',[$id,$eventId])->fetchColumn();
        if($stored!==$payload)fail('Entry changed. Retry sync.');
        reply(['accepted'=>true,'synced'=>true]);
    }
    $tail=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE event_id=event_id':'ON CONFLICT(event_id) DO NOTHING';
    if(!$replay){
        leadAlertSchema($p);
        $p->beginTransaction();
    }
    $insert=sqlRun($p,"INSERT INTO ace_leads(event_id,business,stamp,payload) VALUES(?,?,?,?) $tail",
        [$eventId,$id,$stamp,$payload]);
    if(!$replay){
        $added=$insert->rowCount()===1;
        if($added)sqlRun($p,'INSERT INTO ace_lead_alerts(event_id) VALUES(?)',[$eventId]);
        $p->commit();
        if($added)autoNewLead($p,$id,$eventId,$data);
    }
    reply(['accepted'=>true,'synced'=>$replay]);
}

function leadDashboard(PDO $p,string $op,array $b):void {
    if($op==='leadAlerts'){
        if(empty($_SESSION['alertsReady'])){
            leadSchema($p);
            leadAlertSchema($p);
            $_SESSION['alertsReady']=true;
        }
        $after=max(0,(int)($b['after']??0));
        $result=sqlRun($p,"SELECT a.seq,l.business FROM ace_lead_alerts a
            JOIN ace_leads l ON l.event_id=a.event_id
            LEFT JOIN ace_lead_trash t ON t.event_id=a.event_id
            LEFT JOIN ace_lead_marks m ON m.event_id=a.event_id
            WHERE a.seq>? AND t.event_id IS NULL AND COALESCE(m.spam,0)=0 ORDER BY a.seq DESC",[$after]);
        $latest=$result->fetch(PDO::FETCH_ASSOC);
        $count=$latest?1:0;
        while($result->fetchColumn()!==false)$count++;
        reply(['count'=>$count,'latest'=>(int)($latest['seq']??$after),'business'=>$latest['business']??'']);
    }
    leadSchema($p);
    $id=(string)($b['business']??'');
    if($op==='leadConnections'){
        reply(['connected'=>$p->query('SELECT k.business FROM ace_lead_keys k JOIN ace_business b ON b.id=k.business')->fetchAll(PDO::FETCH_COLUMN)]);
    }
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
    if($op==='leadBulk'){
        $ids=$b['ids']??[];
        $action=$b['action']??'';
        if(!is_array($ids)||!$ids||count($ids)>100||!in_array($action,['trash','restore','important','spam','inbox'],true))fail('Invalid selection.');
        foreach($ids as $key)if(!is_string($key)||!preg_match('/^[a-f0-9]{64}$/D',$key))fail('Invalid lead.');
        $ids=array_values(array_unique($ids));
        $slots=implode(',',array_fill(0,count($ids),'?'));
        $mysql=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
        $p->beginTransaction();
        try{
            $found=sqlRun($p,"SELECT event_id FROM ace_leads WHERE event_id IN ($slots) ORDER BY event_id".($mysql?' FOR UPDATE':''),$ids)->fetchAll(PDO::FETCH_COLUMN);
            if(count($found)!==count($ids)){
                $p->rollBack();
                fail('Selection changed. Refresh and try again.');
            }
            if($action==='restore'){
                sqlRun($p,"DELETE FROM ace_lead_trash WHERE event_id IN ($slots)",$ids);
            }elseif($action==='trash'){
                $tail=$mysql?'ON DUPLICATE KEY UPDATE event_id=event_id':'ON CONFLICT(event_id) DO NOTHING';
                foreach($found as $key)sqlRun($p,"INSERT INTO ace_lead_trash(event_id) VALUES(?) $tail",[$key]);
            }else{
                $field=$action==='important'?'important':'spam';
                $value=$action==='inbox'?0:1;
                $tail=$mysql?"ON DUPLICATE KEY UPDATE $field=?":"ON CONFLICT(event_id) DO UPDATE SET $field=?";
                foreach($found as $key)sqlRun($p,"INSERT INTO ace_lead_marks(event_id,$field) VALUES(?,?) $tail",[$key,$value,$value]);
            }
            $p->commit();
        }catch(Throwable $e){
            if($p->inTransaction())$p->rollBack();
            throw $e;
        }
        reply(['ok'=>true]);
    }
    if($op==='leadMark'){
        $event=(string)($b['id']??'');
        $field=$b['field']??'';
        if(!in_array($field,['important','spam'],true)||!is_bool($b['value']??null)||
           !sqlRun($p,'SELECT 1 FROM ace_leads WHERE event_id=?',[$event])->fetchColumn())fail('Invalid lead or mark.');
        $value=(int)$b['value'];
        $tail=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?"ON DUPLICATE KEY UPDATE $field=?":"ON CONFLICT(event_id) DO UPDATE SET $field=?";
        sqlRun($p,"INSERT INTO ace_lead_marks(event_id,$field) VALUES(?,?) $tail",[$event,$value,$value]);
        reply(['ok'=>true]);
    }
    $start=(int)($b['start']??0);$end=(int)($b['end']??0);
    if($start<=0||$end<=$start)fail('Check your date range.');
    $args=[$start,$end];
    $where=' FROM ace_leads l LEFT JOIN ace_lead_marks m ON m.event_id=l.event_id LEFT JOIN ace_lead_trash t ON t.event_id=l.event_id WHERE stamp>=? AND stamp<?';
    if($id!==''){$where.=' AND business=?';$args[]=$id;}
    // Scope identical form names and IDs to their own company.
    $formExpr=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'
        ? "JSON_UNQUOTE(JSON_EXTRACT(l.payload,'$.form'))"
        : "json_extract(l.payload,'$.form')";
    $forms=sqlRun($p,"SELECT DISTINCT l.business, $formExpr AS form_name".$where." ORDER BY form_name",$args)->fetchAll(PDO::FETCH_ASSOC);
    $form=(string)($b['form']??'');
    if($form!==''){
        if($id==='')fail('Select a company for this form.');
        $where.=" AND $formExpr=?";
        $args[]=$form;
    }
    $term=trim((string)($b['term']??''));
    if($term!==''){
        $where.=" AND LOWER(payload) LIKE LOWER(?) ESCAPE '!'";
        $args[]='%'.strtr(substr(json_encode($term,JSON_INVALID_UTF8_SUBSTITUTE),1,-1),['!'=>'!!','%'=>'!%','_'=>'!_']).'%';
    }
    $stats=sqlRun($p,'SELECT COUNT(*) AS n, COUNT(t.event_id) AS removed, SUM(CASE WHEN t.event_id IS NULL AND spam=1 THEN 1 ELSE 0 END) AS junk, SUM(CASE WHEN t.event_id IS NULL AND important=1 AND spam=0 THEN 1 ELSE 0 END) AS stars'.$where,$args)->fetch(PDO::FETCH_ASSOC);
    $tabs=['inbox'=>(int)$stats['n']-(int)$stats['junk']-(int)$stats['removed'],'trash'=>(int)$stats['removed'],'important'=>(int)$stats['stars'],'spam'=>(int)$stats['junk']];
    $where.=($b['folder']??'inbox')==='trash'?' AND t.event_id IS NOT NULL':' AND t.event_id IS NULL';
    $where.=match($b['folder']??'inbox'){
        'trash'=>'', 'spam'=>' AND m.spam=1','important'=>' AND m.spam=0 AND m.important=1',
        default=>' AND COALESCE(m.spam,0)=0'
    };
    $counts=sqlRun($p,'SELECT business, COUNT(*) AS total'.$where.' GROUP BY business ORDER BY total DESC',$args)->fetchAll(PDO::FETCH_KEY_PAIR);
    $total=array_sum($counts);
    $size=max(1,min(100,(int)($b['size']??10)));
    $page=max(1,min((int)ceil($total/$size),(int)($b['page']??1)));
    $offset=($page-1)*$size;
    $list=sqlRun($p,'SELECT l.event_id, business, stamp, payload, m.important, m.spam'.$where." ORDER BY stamp DESC,l.event_id DESC LIMIT $size OFFSET $offset",$args);
    $items=[];
    foreach($list as $r){
        $items[]=['id'=>$r['event_id'],'important'=>(bool)$r['important'],'spam'=>(bool)$r['spam'],'business'=>$r['business'],'stamp'=>(int)$r['stamp'],'autoReply'=>null]+json_decode($r['payload'],true);
    }
    // Read only the displayed events, independently of the Settings history limit.
    if($items){
        try{
            autoSchema($p);
            $ids=array_column($items,'id');
            $slots=implode(',',array_fill(0,count($ids),'?'));
            $logs=sqlRun($p,"SELECT event_id,business,state,updated,attempts FROM ace_reply_log WHERE event_id IN ($slots)",$ids)->fetchAll(PDO::FETCH_UNIQUE|PDO::FETCH_ASSOC);
            foreach($items as $i=>$item){
                $log=$logs[$item['id']]??null;
                if($log && $log['business']===$item['business'])$items[$i]['autoReply']=$log;
                elseif(($item['saved_event']??'')===$item['id'])$items[$i]['autoReply']=['state'=>'Saved import','attempts'=>0];
            }
        }catch(Throwable $e){
            error_log('Enquiry email history unavailable');
            foreach($items as $i=>$item)$items[$i]['autoReply']=['state'=>'Log unavailable'];
        }
    }
    reply(['forms'=>$forms,'tabs'=>$tabs,'counts'=>(object)$counts,'items'=>$items,'total'=>$total,'page'=>$page,
        'connected'=>$p->query('SELECT k.business FROM ace_lead_keys k JOIN ace_business b ON b.id=k.business')->fetchAll(PDO::FETCH_COLUMN)]);
}
