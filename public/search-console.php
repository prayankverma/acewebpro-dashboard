<?php
declare(strict_types=1);

require_once __DIR__.'/google-oauth.php';
const SC_API = 'https://www.googleapis.com/webmasters/v3/sites';
const SC_TOKEN = 'https://oauth2.googleapis.com/token';
function scDirectory(): string {
    global $hostStorage,$managed,$splitLayout;
    return ($managed || $splitLayout) ? $hostStorage : STORAGE;
}
function scKey(): string {
    return scDirectory().'config/search-console.json';
}
function scState(): array {
    $state = json_decode((string)@file_get_contents(scDirectory().'search-console-status.json'), true);
    return ['configured'=>is_readable(scRefreshPath())||is_readable(scKey()),'oauthReady'=>is_readable(scClientPath()),'oauth'=>is_readable(scRefreshPath())] + (is_array($state)?$state:[]);
}
function scRequest(string $url, string $token='', ?string $body=null): array {
    $ch = curl_init($url);
    $headers = $token ? ['Authorization: Bearer '.$token,'Content-Type: application/json'] : ['Content-Type: application/x-www-form-urlencoded'];
    curl_setopt_array($ch,[CURLOPT_HTTPHEADER=>$headers,CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>12]);
    if ($body!==null) curl_setopt($ch,CURLOPT_POSTFIELDS,$body);
    $response=curl_exec($ch);
    $code=curl_getinfo($ch,CURLINFO_HTTP_CODE);
    $out=json_decode((string)$response,true);
    if ($code!==200 || !is_array($out)) throw new RuntimeException('Google request failed ('.$code.').');
    return $out;
}
function scAccess(): string {
    if (is_readable(scRefreshPath())) {
        return scOAuthExchange(['grant_type'=>'refresh_token','refresh_token'=>trim((string)file_get_contents(scRefreshPath()))])['access_token'];
    }
    $key=json_decode((string)@file_get_contents(scKey()),true);
    if (empty($key['client_email']) || empty($key['private_key'])) throw new RuntimeException('Missing service account.');
    $encode=static fn($v)=>rtrim(strtr(base64_encode($v),'+/','-_'),'=');
    $jwt=$encode('{"alg":"RS256","typ":"JWT"}').'.'.$encode(json_encode([
        'iss'=>$key['client_email'],'scope'=>'https://www.googleapis.com/auth/webmasters.readonly',
        'aud'=>SC_TOKEN,'iat'=>time(),'exp'=>time()+3500
    ]));
    if (!openssl_sign($jwt,$signature,$key['private_key'],OPENSSL_ALGO_SHA256)) throw new RuntimeException('Invalid key.');
    $out=scRequest(SC_TOKEN,'',http_build_query(['grant_type'=>'urn:ietf:params:oauth:grant-type:jwt-bearer','assertion'=>$jwt.'.'.$encode($signature)]));
    if (empty($out['access_token'])) throw new RuntimeException('Google authentication failed.');
    return $out['access_token'];
}
function scMatch(string $url,array $sites): ?string {
    $url=trim($url);
    if (!preg_match('~^https?://~i',$url)) $url='https://'.$url;
    $host=strtolower((string)parse_url($url,PHP_URL_HOST));
    if (!$host) return null;
    $path=rtrim((string)parse_url($url,PHP_URL_PATH),'/').'/';
    $prefix=strtolower(parse_url($url,PHP_URL_SCHEME).'://'.$host).$path;
    $best=null;
    foreach ($sites as $site) {
        if (!in_array($site['permissionLevel']??'',['siteOwner','siteFullUser','siteRestrictedUser'],true)) continue;
        $id=$site['siteUrl'];
        if (str_starts_with($id,'sc-domain:')) {
            $domain=strtolower(substr($id,10));
            if ($domain===$host || 'www.'.$domain===$host) $best=$id;
        } elseif (rtrim($id,'/').'/'===$prefix) return $id;
    }
    return $best;
}
function scReport(string $id,string $token): array {
    $base=SC_API.'/'.rawurlencode($id);
    $now=new DateTimeImmutable('today',new DateTimeZone('America/Los_Angeles'));
    $response=scRequest($base.'/searchAnalytics/query',$token,json_encode([
        'startDate'=>$now->modify('-465 days')->format('Y-m-d'),'endDate'=>$now->format('Y-m-d'),
        'dimensions'=>['date','device'],'rowLimit'=>2500,'dataState'=>'final','type'=>'web'
    ]));
    // Daily tuples: clicks, impressions, weighted position sum, mobile, desktop, tablet clicks.
    $days=[];
    foreach ($response['rows']??[] as $row) {
        [$date,$device]=$row['keys'];
        $days[$date]??=[0,0,0,0,0,0];
        $days[$date][0]+=(int)$row['clicks'];
        $days[$date][1]+=(int)$row['impressions'];
        $days[$date][2]+=$row['position']*$row['impressions'];
        $slot=['MOBILE'=>3,'DESKTOP'=>4,'TABLET'=>5][$device]??null;
        if ($slot!==null) $days[$date][$slot]+=(int)$row['clicks'];
    }
    ksort($days);
    $fields=['gsc'=>'Verified'];
    if ($days) {
        $date=array_key_last($days);
        [$clicks,$views,$weight]=$days[$date];
        $fields+=['scDate'=>$date,'scClicks'=>(string)$clicks,'scViews'=>(string)$views,
            'scPosition'=>$views?(string)round($weight/$views,2):''];
    }
    try {
        $maps=scRequest($base.'/sitemaps',$token)['sitemap']??[];
        $status=$maps?'Success':'Not submitted';
        foreach ($maps as $map) {
            if ((int)($map['errors']??0)>0) {$status='Has errors';break;}
            if (!empty($map['isPending'])) $status='Pending';
        }
        $fields['scMap']=$status;
    } catch (Throwable $e) { /* Preserve the last sitemap result. */ }
    return [$fields,$days];
}
function scStore(PDO $p,array $row,array $data,array $fields): void {
    if (!empty($data['scDate']) && ($fields['scDate']??'')<$data['scDate'])
        unset($fields['scDate'],$fields['scClicks'],$fields['scViews'],$fields['scPosition']);
    $changes=array_diff_assoc($fields,$data);
    if (!$changes) return;
    $stamp=time()*1000;
    $p->beginTransaction();
    try {
        $update=$p->prepare('UPDATE ace_business SET data=?,rev=rev+1,modified=? WHERE id=? AND rev=?');
        $update->execute([json_encode($changes+$data,JSON_THROW_ON_ERROR),$stamp,$row['id'],$row['rev']]);
        if (!$update->rowCount()) throw new RuntimeException('Concurrent edit.');
        $log=$p->prepare('INSERT INTO ace_log(business,fieldname,before_value,after_value,stamp,changed_by) VALUES(?,?,?,?,?,?)');
        foreach ($changes as $k=>$v) $log->execute([$row['id'],$k,$data[$k]??'',$v,$stamp,'Google Search Console']);
        $p->commit();
    } catch (Throwable $e) {$p->rollBack();throw $e;}
}
function scSync(PDO $p,bool $force=false): array {
    $lock=fopen(scDirectory().'search-console.lock','c');
    if (!$lock || !flock($lock,LOCK_EX|LOCK_NB)) throw new RuntimeException('Sync busy.');
    try {
        $last=scState();
        if (!$force && isset($last['history']) && time()-($last['checked']??0)<86400) return $last;
        $token=scAccess();
        $sites=scRequest(SC_API,$token)['siteEntry']??[];
        try {$p->query('SELECT changed_by FROM ace_log WHERE 1=0');}
        catch (PDOException $e) {$p->exec('ALTER TABLE ace_log ADD COLUMN changed_by VARCHAR(190) NULL');}
        $results=[];
        $history=[];
        foreach ($p->query('SELECT id,rev,data FROM ace_business')->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $data=json_decode($row['data'],true);
            $id=scMatch(trim($data['url']??'')?:($data['website']??''),$sites);
            $key=$row['id'];
            if (!$id) {$results[$key]='No matching property';continue;}
            try {
                [$fields,$days]=scReport($id,$token);
                $history[$key]=['site'=>trim($data['url']??'')?:($data['website']??''),'property'=>$id,'days'=>$days];
                scStore($p,$row,$data,$fields);
                $results[$key]=!isset($fields['scDate'])?'No performance data':(!isset($fields['scMap'])?'Sitemap unavailable':($fields['scDate']<($data['scDate']??'')?'Newer entry kept':'Synced'));
            } catch (Throwable $e) {
                $results[$key]='Sync failed';
                if (($last['history'][$key]['property']??null)===$id) $history[$key]=$last['history'][$key];
            }
        }
        $state=['checked'=>time(),'results'=>$results,'history'=>$history];
        $file=scDirectory().'search-console-status.json';
        if (!file_put_contents($file.'.tmp',json_encode($state)) || !rename($file.'.tmp',$file)) throw new RuntimeException('Status unavailable.');
        return scState();
    } finally {fclose($lock);}
}
