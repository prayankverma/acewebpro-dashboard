<?php
declare(strict_types=1);

require_once __DIR__.'/reply-template.php';

function autoSchema(PDO $p):void {
    $p->exec("CREATE TABLE IF NOT EXISTS ace_reply_colors (business CHAR(36) PRIMARY KEY, color VARCHAR(7) NOT NULL)");
    $p->exec("CREATE TABLE IF NOT EXISTS ace_reply_rules (business CHAR(36) PRIMARY KEY, enabled INT NOT NULL, subject_line TEXT NOT NULL, message_body TEXT NOT NULL)");
    $p->exec("CREATE TABLE IF NOT EXISTS ace_reply_log (event_id CHAR(64) PRIMARY KEY, business CHAR(36) NOT NULL, state VARCHAR(20) NOT NULL, updated BIGINT NOT NULL, attempts INT NOT NULL)");
}
function autoRule(PDO $p,string $id):array {
    $rule=sqlRun($p,'SELECT * FROM ace_reply_rules WHERE business=?',[$id])->fetch(PDO::FETCH_ASSOC);
    return ['color'=>sqlRun($p,'SELECT color FROM ace_reply_colors WHERE business=?',[$id])->fetchColumn()?:'','enabled'=>!empty($rule['enabled']),'subject'=>$rule['subject_line']??'Thank you for contacting {business}',
        'message'=>$rule['message_body']??"Hi {name},\n\nThank you for contacting {business}. We have received your enquiry and our team will get back to you shortly.\n\nBest regards,\n{business}"];
}
function autoSend(PDO $p,string $id,string $event,array $lead,array $rule,bool $retry=false):void {
    $to=trim($lead['email']??'');
    if(!$rule['enabled']||!filter_var($to,FILTER_VALIDATE_EMAIL)||strcasecmp($to,MAILBOX)===0)return;
    $data=json_decode((string)sqlRun($p,'SELECT data FROM ace_business WHERE id=?',[$id])->fetchColumn(),true);
    if(empty($data['name']))return;
    $now=time();
    if($retry){
        $claim=sqlRun($p,"UPDATE ace_reply_log SET state='Sending', updated=?, attempts=attempts+1 WHERE event_id=? AND business=? AND state='Failed'",[$now,$event,$id]);
        if(!$claim->rowCount())fail('Already retried or unavailable.');
    }else{
        // Only the first webhook for this event may claim an automatic send.
        $tail=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE event_id=event_id':'ON CONFLICT(event_id) DO NOTHING';
        $claim=sqlRun($p,"INSERT INTO ace_reply_log(event_id,business,state,updated,attempts) VALUES(?,?,'Sending',?,1) $tail",[$event,$id,$now]);
        if(!$claim->rowCount())return;
    }
    $ok=false;
    try{
        $business=trim((string)$data['name']);
        $vars=['{name}'=>trim($lead['name']??'')?:'there','{business}'=>$business];
        $subject=preg_replace('/[\r\n]+/',' ',strtr($rule['subject'],$vars));
        $text=strtr($rule['message'],$vars);
        $ok=deliver($to,$subject,$text,'',replyBrand($data,$rule['color']));
    }catch(Throwable $e){error_log('Enquiry confirmation failed');}
    sqlRun($p,'UPDATE ace_reply_log SET state=?,updated=? WHERE event_id=? AND business=?',[$ok?'Sent':'Failed',time(),$event,$id]);
}
function autoNewLead(PDO $p,string $id,string $event,array $lead):void {
    try{
        autoSchema($p);
        $rule=autoRule($p,$id);
        $email=trim($lead['email']??'');
        $skip=match(true){
            !$rule['enabled']=>'Disabled',
            !filter_var($email,FILTER_VALIDATE_EMAIL)=>'No valid email',
            strcasecmp($email,MAILBOX)===0=>'Sender address',
            default=>''
        };
        if($skip!==''){
            $tail=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE event_id=event_id':'ON CONFLICT(event_id) DO NOTHING';
            sqlRun($p,"INSERT INTO ace_reply_log(event_id,business,state,updated,attempts) VALUES(?,?,?,?,0) $tail",[$event,$id,$skip,time()]);
            return;
        }
        // Acknowledge the saved lead before SMTP on PHP-FPM hosts.
        if(function_exists('fastcgi_finish_request')){
            ignore_user_abort(true);
            echo json_encode(['accepted'=>true,'synced'=>false]);
            fastcgi_finish_request();
            try{autoSend($p,$id,$event,$lead,$rule);}catch(Throwable $e){error_log('Enquiry confirmation unavailable');}
            exit;
        }
        autoSend($p,$id,$event,$lead,$rule);
    }catch(Throwable $e){error_log('Enquiry confirmation unavailable');}
}
function autoSettings(PDO $p,string $op,array $b,string $owner):void {
    leadSchema($p);
    autoSchema($p);
    $id=(string)($b['business']??'');
    $data=json_decode((string)sqlRun($p,'SELECT data FROM ace_business WHERE id=?',[$id])->fetchColumn(),true);
    if(empty($data['name']))fail('Choose a business.');
    $ready=mailKey()!==''&&function_exists('curl_init');
    if($op==='replyAll'){
        if(!is_bool($b['enabled']??null))fail('Select enable or disable.');
        $enabled=(int)$b['enabled'];
        if($enabled&&!$ready)fail('Configure Email & SMTP first.');
        $defaults=autoRule($p,'');
        // One atomic statement. Existing businesses retain their saved templates.
        $tail=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE enabled=?':'ON CONFLICT(business) DO UPDATE SET enabled=?';
        sqlRun($p,"INSERT INTO ace_reply_rules(business,enabled,subject_line,message_body) SELECT id,?,?,? FROM ace_business WHERE 1=1 $tail",[$enabled,$defaults['subject'],$defaults['message'],$enabled]);
    }
    if($op==='replySave'||$op==='replyTest'){
        $subject=trim((string)($b['subject']??''));
        $message=trim((string)($b['message']??''));
        $enabled=($b['enabled']??false)===true;
        if($enabled&&!$ready)fail('Configure Email & SMTP first.');
        if($subject===''||strlen($subject)>240||preg_match('/[\r\n]/',$subject)||$message===''||strlen($message)>12000)fail('Check the subject and message length.');
        $color=(string)($b['color']??autoRule($p,$id)['color']);
        if($color!==''&&!preg_match('/^#[0-9a-f]{6}$/iD',$color))fail('Invalid email color.');
        if($op==='replyTest'){
            if(!$ready||!filter_var($owner,FILTER_VALIDATE_EMAIL))fail('Check your owner email and SMTP settings.');
            $vars=['{name}'=>'Alex','{business}'=>trim($data['name'])];
            $title=preg_replace('/[\r\n]+/',' ',strtr($subject,$vars));
            if(!deliver($owner,'[Test] '.$title,strtr($message,$vars),'',replyBrand($data,$color)))fail('Test email failed. Check SMTP settings.');
            reply(['tested'=>true]);
        }
        $mysql=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
        $p->beginTransaction();
        $upsert=$mysql?'ON DUPLICATE KEY UPDATE color=?':'ON CONFLICT(business) DO UPDATE SET color=?';
        sqlRun($p,"INSERT INTO ace_reply_colors(business,color) VALUES(?,?) $upsert",[$id,$color,$color]);
        $tail=$mysql?'ON DUPLICATE KEY UPDATE enabled=?,subject_line=?,message_body=?':'ON CONFLICT(business) DO UPDATE SET enabled=?,subject_line=?,message_body=?';
        sqlRun($p,"INSERT INTO ace_reply_rules(business,enabled,subject_line,message_body) VALUES(?,?,?,?) $tail",[$id,(int)$enabled,$subject,$message,(int)$enabled,$subject,$message]);
        $p->commit();
    }
    $rule=autoRule($p,$id);
    if($op==='replyRetry'){
        if(!$ready||!$rule['enabled'])fail('Enable automation and configure SMTP first.');
        $event=(string)($b['event']??'');
        $payload=sqlRun($p,'SELECT l.payload FROM ace_leads l LEFT JOIN ace_lead_marks m ON m.event_id=l.event_id LEFT JOIN ace_lead_trash t ON t.event_id=l.event_id WHERE l.business=? AND l.event_id=? AND t.event_id IS NULL AND COALESCE(m.spam,0)=0',[$id,$event])->fetchColumn();
        if(!$payload)fail('Cannot retry a missing, spam or deleted enquiry.');
        autoSend($p,$id,$event,json_decode($payload,true),$rule,true);
    }
    $log=sqlRun($p,'SELECT r.event_id,r.state,r.updated,r.attempts,l.payload FROM ace_reply_log r JOIN ace_leads l ON l.event_id=r.event_id AND l.business=r.business WHERE r.business=? ORDER BY r.updated DESC LIMIT 30',[$id])->fetchAll(PDO::FETCH_ASSOC);
    foreach($log as &$row){
        $row['email']=json_decode($row['payload'],true)['email']??'';
        unset($row['payload']);
    }
    $summary=$p->query('SELECT COUNT(*) AS total, COALESCE(SUM(r.enabled),0) AS active FROM ace_business b LEFT JOIN ace_reply_rules r ON b.id=r.business')->fetch(PDO::FETCH_ASSOC);
    $autoColor=replyLogoColor($data['companyLogo']??'');
    $sample=replyMarkup(replyBrand($data,'#061a37'),'');
    reply(['autoColor'=>$autoColor,'sample'=>$sample,'total'=>(int)$summary['total'],'active'=>(int)$summary['active'],'rule'=>$rule,'log'=>$log,'ready'=>$ready,'sender'=>MAILBOX]);
}
