<?php
declare(strict_types=1);
const MAILBOX='notification@workspace.acewebpro.com';
function mailKey():string {
    $file=STORAGE.'smtp.secret';
    return (string)(getenv('ACE_SMTP_PASSWORD') ?: (is_readable($file)?trim(file_get_contents($file)):''));
}
function deliver(string $to,string $subject,string $body,string $secret='',array $brand=[]):bool{
    $secret=$secret?:mailKey();
    if(!$secret||!filter_var($to,FILTER_VALIDATE_EMAIL)||!function_exists('curl_init'))return false;
    $mail="From: AceWebPro <".MAILBOX.">\r\nTo: <$to>\r\nDate: ".date(DATE_RFC2822)."\r\nSubject: =?UTF-8?B?".base64_encode($subject)."?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n".chunk_split(base64_encode($body));
    if($brand){
        $escape=static fn($v)=>htmlspecialchars($v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
        $encoded=static fn($v)=>'=?UTF-8?B?'.base64_encode($v).'?=';
        $boundary='ace'.bin2hex(random_bytes(12));
        $logo=$brand['logo'];
        $html=replyMarkup($brand,$body);
        $mail='From: '.$encoded($brand['business']).' <'.MAILBOX.">\r\nTo: <$to>\r\n";
        if($brand['reply'])$mail.='Reply-To: <'.$brand['reply'].">\r\n";
        $mail.='Date: '.date(DATE_RFC2822)."\r\nSubject: ".$encoded($subject)."\r\nMIME-Version: 1.0\r\n";
        $mail.="Content-Type: multipart/related; boundary=\"$boundary\"\r\n\r\n--$boundary\r\n";
        $mail.="Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n".chunk_split(base64_encode($html));
        if($logo)$mail.="--$boundary\r\nContent-Type: image/png\r\nContent-ID: <business-logo>\r\nContent-Disposition: inline\r\nContent-Transfer-Encoding: base64\r\n\r\n".chunk_split($logo);
        $mail.="--$boundary--\r\n";
    }
    $stream=fopen('php://memory','r+');
    fwrite($stream,$mail);rewind($stream);
    $ch=curl_init('smtps://smtp.hostinger.com:465');
    curl_setopt_array($ch,[CURLOPT_USERNAME=>MAILBOX,CURLOPT_PASSWORD=>$secret,CURLOPT_MAIL_FROM=>'<'.MAILBOX.'>',CURLOPT_MAIL_RCPT=>['<'.$to.'>'],CURLOPT_UPLOAD=>true,CURLOPT_INFILE=>$stream,CURLOPT_INFILESIZE=>strlen($mail),CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>16,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2]);
    $ok=curl_exec($ch)!==false && curl_getinfo($ch,CURLINFO_RESPONSE_CODE)===250;
    fclose($stream);return $ok;
}
function sqlRun(PDO $db,string $sql,array $values=[]):PDOStatement{
    $q=$db->prepare($sql);$q->execute($values);return $q;
}
function authSchema(PDO $p):void{
    $p->exec("CREATE TABLE IF NOT EXISTS ace_users(email VARCHAR(190) PRIMARY KEY,display_name VARCHAR(100) NOT NULL,level_name VARCHAR(20) NOT NULL,enabled INT DEFAULT 1,pass_hash VARCHAR(255) DEFAULT NULL,version_no INT DEFAULT 1,code_hash VARCHAR(255),purpose VARCHAR(12),deadline BIGINT DEFAULT 0,tries INT DEFAULT 0,last_login BIGINT DEFAULT 0)");
    $p->exec("CREATE TABLE IF NOT EXISTS ace_limits(bucket VARCHAR(64) PRIMARY KEY,hits INT,expires BIGINT)");
}
function limitAuth(PDO $p,string $key,int $max,int $ttl):void{
    $now=time();$id=hash('sha256',$key.'|'.intdiv($now,$ttl));
    $tail=$p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'ON DUPLICATE KEY UPDATE hits=hits+1':'ON CONFLICT(bucket) DO UPDATE SET hits=hits+1';
    sqlRun($p,"INSERT INTO ace_limits(bucket,hits,expires) VALUES(?,1,?) $tail",[$id,$now+$ttl]);
    if(random_int(1,20)===1)sqlRun($p,'DELETE FROM ace_limits WHERE expires<?',[$now]);
    if(sqlRun($p,'SELECT hits FROM ace_limits WHERE bucket=?',[$id])->fetchColumn()>$max)fail('Too many attempts. Please try again later.');
}
function identity(PDO $p,string $email){
    return sqlRun($p,'SELECT * FROM ace_users WHERE email=?',[$email])->fetch(PDO::FETCH_ASSOC);
}
function profileSchema(PDO $p):void{
    $p->exec("CREATE TABLE IF NOT EXISTS ace_user_profiles (email VARCHAR(190) PRIMARY KEY, phone VARCHAR(40) NOT NULL, job_title VARCHAR(100) NOT NULL, photo TEXT NOT NULL)");
}
function moduleField(string $key):?int{
    if(in_array($key,['name','phone','email','website','address','notes','companyLogo'],true))return 1;
    if(in_array($key,['url','site','tech','ssl','sslDate','backupDate','webDate','webNotes'],true))return 2;
    if(preg_match('/^(Facebook|Instagram|LinkedIn|YouTube|X|TikTok)_/D',$key))return 3;
    if(preg_match('/^extraDomain[a-f0-9]{32}$/D',$key)||in_array($key,['provider','manualDomain','domainStatus','domainDate','host','hostDate'],true))return 7;
    if(in_array($key,['gsc','scDate','scClicks','scViews','scPosition','scMap','scNotes'],true))return 11;
    if($key==='ga')return 12;
    if(in_array(preg_replace('/^proposed_/','',$key),['gName','maps','category','secondary','gmb','profile','listing','gPhone','additional','gEmail','gWeb','whatsapp','booking','gAddress','city','state','country','postal','areas','hours','rating','reviews','verifiedDate','checkedDate','method','pending','internal','gDescription','holidayHours','services','photos','social','cover','logo','gAudit','gReviewStamp','gCheckedBy','ack'],true))return 4;
    return null;
}
function moduleAllowed(?array $modules,int $page):bool{
    return $modules===null||in_array((string)$page,$modules,true);
}
function moduleRead(array $modules,string $key):bool{
    if(in_array($key,['name','companyLogo'],true))return true;
    if(in_array($key,['url','website'],true)&&array_intersect($modules,['2','7','11','12','13']))return true;
    $page=moduleField($key);
    return $page!==null&&moduleAllowed($modules,$page);
}
function accessSchema(PDO $p):void{
    $p->exec("CREATE TABLE IF NOT EXISTS ace_module_access (email VARCHAR(190) PRIMARY KEY, modules TEXT NOT NULL)");
}
function moduleAccess(PDO $p,string $email):?array{
    $raw=sqlRun($p,'SELECT modules FROM ace_module_access WHERE email=?',[$email])->fetchColumn();
    if($raw===false)return null;
    $ids=json_decode($raw,true);
    return is_array($ids)?array_values($ids):[];
}
function requestedAccess(PDO $p,array $b,?array $previous):?array{
    if(!array_key_exists('scope',$b))return $previous;
    if($b['scope']==='all')return null;
    $ids=$b['modules']??null;
    if($b['scope']!=='selected'||!is_array($ids)||!$ids)fail('Choose at least one module.');
    $valid=['0','1','2','3','4','6','7','9','11','12','13'];
    foreach($ids as $id)if(!is_string($id)||!in_array($id,$valid,true))fail('Invalid module selection.');
    return array_values(array_unique($ids));
}
function storeAccess(PDO $p,string $email,?array $ids):void{
    sqlRun($p,'DELETE FROM ace_module_access WHERE email=?',[$email]);
    if($ids!==null)sqlRun($p,'INSERT INTO ace_module_access(email,modules) VALUES(?,?)',[$email,json_encode($ids,JSON_THROW_ON_ERROR)]);
}
function profileFields(array $b,array $existing):array{
    $phone=trim((string)($b['phone']??$existing['phone']??''));
    $job=trim((string)($b['job_title']??$existing['job_title']??''));
    $photo=$b['photo']??$existing['photo']??'';
    if(strlen($phone)>40||($phone!==''&&!preg_match('/^[+0-9(). #x-]+$/iD',$phone)))fail('Check the mobile number.');
    if(strlen($job)>100)fail('Use a shorter job title.');
    if(!is_string($photo)||strlen($photo)>60000)fail('Profile picture is too large.');
    if($photo!==''){
        $bytes=base64_decode($photo,true);
        $info=$bytes!==false?@getimagesizefromstring($bytes):false;
        if(!$info||$info[2]!==IMAGETYPE_JPEG||$info[0]!==160||$info[1]!==160)fail('Invalid profile picture.');
        $photo=base64_encode($bytes);
    }
    return ['phone'=>$phone,'job_title'=>$job,'photo'=>$photo];
}
function memberInfo(array $u):array{
    return ['email'=>$u['email'],'name'=>$u['display_name'],'role'=>$u['level_name']];
}
function newPassword(array $b):string{
    $pw=(string)($b['newPassword']??'');
    if(strlen($pw)<12||strlen($pw)>72||str_contains($pw,"\0"))fail('Use a password of 12 to 72 bytes.');
    return password_hash($pw,PASSWORD_DEFAULT);
}
function signIn(array $u,bool $loadDashboard=false):void{
    session_regenerate_id(true);
    $_SESSION=['last'=>time(),'user'=>$u['email'],'version'=>(int)$u['version_no']];
    if(!$loadDashboard)reply(['ok'=>true]);
}
function authorize(PDO $p,string $op,array $b):array{
    authSchema($p);
    $owner=(bool)$p->query("SELECT 1 FROM ace_users WHERE level_name='owner'")->fetchColumn();
    $mail=mailKey()!=='';
    $email=strtolower(trim((string)($b['email']??'')));
    $valid=strlen($email)<=190&&filter_var($email,FILTER_VALIDATE_EMAIL);
    $ip=$_SERVER['REMOTE_ADDR']??'unknown';
    $guest=['login'=>true,'ownerSet'=>$owner,'mailReady'=>$mail];
    if(in_array($op,['login','requestCode','verifyCode','resetPassword'],true)){
        limitAuth($p,'ip'.$ip,45,900);
        if(!$owner&&$op==='login'){
            limitAuth($p,'owner-login',8,300);
            $hash=$p->query('SELECT hash FROM ace_admin WHERE id=1')->fetchColumn();
            if(!$hash||!password_verify((string)($b['password']??''),$hash))fail('Incorrect administrator password.');
            signIn(['email'=>'','version_no'=>0]);
        }
        if(!$owner||!$valid)fail('Enter a valid account email.');
        $u=identity($p,$email);
        if(!$u && in_array($op,['login','requestCode'],true)){
            limitAuth($p,'unknown-email'.$ip,8,900);
            fail('Email not registered.');
        }
        if($op==='requestCode'){
            if(!$u['enabled'])fail('Unable to sign in. Contact your administrator.');
            if(!$mail)fail('Email delivery is not configured. Contact your administrator.');
            limitAuth($p,'send'.$email,1,60);limitAuth($p,'hour'.$email,6,3600);limitAuth($p,'mail'.$ip,12,3600);
            $purpose=($b['purpose']??'')==='reset'?'reset':'login';
            if($u&&$u['enabled']){
                $code=(string)random_int(100000,999999);
                $hash=password_hash($code,PASSWORD_DEFAULT);
                if(!sqlRun($p,'UPDATE ace_users SET code_hash=?,purpose=?,deadline=?,tries=0 WHERE email=? AND enabled=1 AND version_no=?',[$hash,$purpose,time()+600,$email,$u['version_no']])->rowCount())fail('Account changed. Please try again.');
                $action=$purpose==='login'?'sign in':'reset your password';
                if(!deliver($email,'AceWebPro verification code',"Use $code to $action to AceWebPro. This code expires in 10 minutes. Never share it. If you did not request it, ignore this email.")){
                    sqlRun($p,'UPDATE ace_users SET code_hash=NULL WHERE email=? AND code_hash=?',[$email,$hash]);
                    error_log('AceWebPro SMTP delivery failed');
                    fail('Could not send the code. Please try again later.');
                }
            }
            reply(['ok'=>true]);
        }
        limitAuth($p,'attempt'.$email,10,600);
        if($op==='login'){
            $ok=password_verify((string)($b['password']??''),$u['pass_hash']??'$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.');
            if(!$ok||!$u||!$u['enabled']||!$u['pass_hash'])fail('Email or password is incorrect.');
        }else{
            $reset=$op==='resetPassword';
            $error='Code invalid or expired. Request a new code.';
            if(!$u||!$u['enabled']||!$u['code_hash']||$u['deadline']<time()||$u['tries']>=5||$u['purpose']!==($reset?'reset':'login'))fail($error);
            $args=[$email,$u['code_hash'],$u['version_no'],time()];
            $where=' WHERE email=? AND code_hash=? AND version_no=? AND deadline>=? AND tries<5 AND enabled=1';
            if(!password_verify((string)($b['code']??''),$u['code_hash'])){
                sqlRun($p,'UPDATE ace_users SET tries=tries+1'.$where,$args);fail($error);
            }
            $set='code_hash=NULL,deadline=0';
            if($reset){$set.=',pass_hash=?,version_no=version_no+1';array_unshift($args,newPassword($b));}
            if(!sqlRun($p,'UPDATE ace_users SET '.$set.$where,$args)->rowCount())fail($error);
            if($reset)reply(['ok'=>true]);
        }
        sqlRun($p,'UPDATE ace_users SET last_login=? WHERE email=?',[time(),$email]);
        signIn($u,($b['loadDashboard']??false)===true);
        // Continue through the normal session and role checks for a dashboard read.
        $op='list';
    }
    if(($_SESSION['last']??0)<time()-7200||!isset($_SESSION['user']))reply($guest);
    $uid=$_SESSION['user'];
    if(!$owner&&$uid===''){
        $me=['email'=>'','name'=>'Administrator','role'=>'owner'];
    }else{
        $u=identity($p,$uid);
        if(!$u||!$u['enabled']||(int)$u['version_no']!==$_SESSION['version'])reply($guest);
        $me=memberInfo($u);
    }
    if($op!=='leadAlerts')$_SESSION['last']=time();
    $admin=$me['role']==='owner';
    if(!$admin&&!in_array($op,$me['role']==='editor'?['list','save','gbpRead','pageSpeed']:['list','gbpRead'],true))fail('Your role does not allow this action.');
    if(!$admin||in_array($op,['editUser','addUser'],true))accessSchema($p);
    if(!$admin)$me['modules']=moduleAccess($p,$uid);
    if($op==='editUser'){
        if(!$admin||!$owner)fail('Only the registered owner can edit users.');
        $old=strtolower(trim((string)($b['original']??'')));
        $name=trim((string)($b['name']??''));
        $target=identity($p,$old);
        if(!$valid||$name===''||strlen($name)>100)fail('Check the full name and email.');
        if(!$target||(int)$target['version_no']!==(int)($b['version']??0))fail('Account changed. Refresh and try again.');
        $self=$target['level_name']==='owner';
        $role=$b['role']??'';
        if($self?($old!==$uid||$role!=='owner'):!in_array($role,['editor','viewer'],true))fail('Invalid role.');
        $changed=$old!==$email;
        if($changed){
            if(strtolower(trim((string)($b['confirmEmail']??'')))!==$email)fail('Email addresses do not match.');
            if(!$self&&!$mail)fail('Connect the notification mailbox before changing a member email.');
            limitAuth($p,'edit-email',8,600);
            if(!password_verify((string)($b['currentPassword']??''),$u['pass_hash']))fail('Check your owner password.');
            if(identity($p,$email))fail('This email is already registered.');
        }
        profileSchema($p);
        $existing=sqlRun($p,'SELECT phone,job_title,photo FROM ace_user_profiles WHERE email=?',[$old])->fetch(PDO::FETCH_ASSOC)?:['phone'=>'','job_title'=>'','photo'=>''];
        $profile=profileFields($b,$existing);
        $previous=moduleAccess($p,$old);
        $access=$self?null:requestedAccess($p,$b,$previous);
        if($previous===$access&&!$changed&&$name===$target['display_name']&&$role===$target['level_name']&&$existing===$profile)reply(['ok'=>true]);
        $p->beginTransaction();
        $version=random_int(100000,2000000000);
        $clear=$changed&&!$self?',pass_hash=NULL,last_login=0':'';
        $q=sqlRun($p,"UPDATE ace_users SET display_name=?,email=?,level_name=?,version_no=?,code_hash=NULL,deadline=0,tries=0 $clear WHERE email=? AND version_no=?",[$name,$email,$role,$version,$old,$target['version_no']]);
        if($q->rowCount()!==1)fail('Account changed. Refresh and try again.');
        if($changed)storeAccess($p,$old,null);
        storeAccess($p,$email,$access);
        if($changed||$existing!==$profile){
            sqlRun($p,'DELETE FROM ace_user_profiles WHERE email=?',[$old]);
            sqlRun($p,'INSERT INTO ace_user_profiles(email,phone,job_title,photo) VALUES(?,?,?,?)',[$email,$profile['phone'],$profile['job_title'],$profile['photo']]);
        }
        $p->commit();
        if($self)signIn(identity($p,$email));
        reply(['ok'=>true]);
    }

    if($op==='claim'||$op==='addUser'){
        $name=trim((string)($b['name']??''));
        if(!$valid||!$name||strlen($name)>100)fail('Check the name and email address.');
        if($op==='claim'){
            if($owner)fail('Owner already registered.');
            limitAuth($p,'claim',6,300);
            $p->beginTransaction();
            $hash=$p->query('SELECT hash FROM ace_admin WHERE id=1'.($p->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':''))->fetchColumn();
            if(!$hash||!password_verify((string)($b['password']??''),$hash))fail('Check the current administrator password.');
            sqlRun($p,"INSERT INTO ace_users(email,display_name,level_name,pass_hash) VALUES(?,?,'owner',?)",[$email,$name,newPassword($b)]);
            $p->exec("UPDATE ace_admin SET hash='disabled' WHERE id=1");
            $p->commit();signIn(identity($p,$email));
        }
        if(!$owner||!$mail)fail('Register the owner and connect email first.');
        if(identity($p,$email))fail('This email already has an account.');
        $role=($b['role']??'')==='editor'?'editor':'viewer';
        $access=requestedAccess($p,$b,null);
        $p->beginTransaction();
        sqlRun($p,'INSERT INTO ace_users(email,display_name,level_name,version_no) VALUES(?,?,?,?)',[$email,$name,$role,random_int(100000,2000000000)]);
        storeAccess($p,$email,$access);
        $p->commit();
        reply(['ok'=>true]);
    }
    if($op==='smtp'){
        if(!$owner||!$admin||!$GLOBALS['splitLayout'])fail('Use the private server configuration.');
        limitAuth($p,'smtp',5,600);
        $pw=(string)($b['secret']??'');
        if(!$pw||strlen($pw)>200||!deliver($uid,'AceWebPro email test','Your AceWebPro notification mailbox is connected.',$pw))fail('SMTP test failed. Check the mailbox, password and SMTP availability.');
        umask(0077);
        $tmp=STORAGE.'.smtp-'.bin2hex(random_bytes(12));
        if(file_put_contents($tmp,$pw)!==strlen($pw)||!rename($tmp,STORAGE.'smtp.secret'))fail('Unable to save the mailbox settings.');
        reply(['ok'=>true]);
    }
    if($op==='toggleUser'||$op==='notifyUser'){
        $target=identity($p,$email);
        if(!$owner||!$target||$target['level_name']==='owner')fail('Select a team member.');
        if($op==='toggleUser'){
            sqlRun($p,'UPDATE ace_users SET enabled=?,version_no=version_no+1,code_hash=NULL WHERE email=?',[!empty($b['enabled'])?1:0,$email]);
        }else{
            limitAuth($p,'notice',30,3600);
            $message=trim((string)($b['message']??''));
            if(!$target['enabled']||!$message||strlen($message)>4000||!deliver($email,'AceWebPro workspace notification',$message))fail('Notification could not be sent.');
        }
        reply(['ok'=>true]);
    }
    $members=[];
    if(!in_array($op,['leadAlerts','leadList','leadBulk','leadMark','leadConnections','leadKey'],true)){
        profileSchema($p);
        $profiles=$admin?$p->query('SELECT email,phone,job_title,photo FROM ace_user_profiles')->fetchAll(PDO::FETCH_UNIQUE|PDO::FETCH_ASSOC):[];
        if($admin){
            $members=$p->query('SELECT email,display_name,level_name,enabled,last_login,version_no FROM ace_users ORDER BY display_name')->fetchAll(PDO::FETCH_ASSOC);
            accessSchema($p);
            $scopes=$p->query('SELECT email,modules FROM ace_module_access')->fetchAll(PDO::FETCH_KEY_PAIR);
            foreach($members as $i=>$member){
                $members[$i]+=$profiles[$member['email']]??[];
                $members[$i]['modules']=isset($scopes[$member['email']])?(json_decode($scopes[$member['email']],true)??[]):null;
            }
        }
        $me+=$admin?($profiles[$uid]??[]):(sqlRun($p,'SELECT job_title,photo FROM ace_user_profiles WHERE email=?',[$uid])->fetch(PDO::FETCH_ASSOC)?:[]);
    }
    return compact('me','members','owner','mail');
}
