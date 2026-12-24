<?php
declare(strict_types=1);

const GA_SCOPE='https://www.googleapis.com/auth/analytics.readonly';
const GA_ADMIN='https://analyticsadmin.googleapis.com/v1beta/';
function gaRefreshPath(): string {return scDirectory().'config/analytics-refresh.secret';}
function gaCachePath(): string {return scDirectory().'analytics-status.json';}
function gaState(): array {
    $connected=is_readable(gaRefreshPath());
    $data=$connected?json_decode((string)@file_get_contents(gaCachePath()),true):[];
    return ['configured'=>$connected,'oauthReady'=>is_readable(scClientPath())]+(is_array($data)?$data:[]);
}
function gaHost(string $raw): string {
    $raw=trim($raw);
    $host=parse_url(preg_match('~^https?://~i',$raw)?$raw:'https://'.$raw,PHP_URL_HOST);
    return preg_replace('/^www\./','',strtolower(rtrim((string)$host,'.')));
}
function gaList(string $path,string $field,string $token): Generator {
    $params=['pageSize'=>200];
    do {
        $result=scRequest(GA_ADMIN.$path.'?'.http_build_query($params),$token);
        foreach ($result[$field]??[] as $item) yield $item;
        $params['pageToken']=$result['nextPageToken']??'';
    } while ($params['pageToken']!=='');
}
function gaStreams(string $token,array $wanted): array {
    $streams=[];$seen=[];$partial=false;
    foreach (gaList('accountSummaries','accountSummaries',$token) as $account) {
        foreach ($account['propertySummaries']??[] as $summary) {
            $property=$summary['property']??'';
            if (!preg_match('~^properties/[0-9]+$~D',$property)||isset($seen[$property])) continue;
            $seen[$property]=true;
            try {
                foreach (gaList($property.'/dataStreams','dataStreams',$token) as $stream) {
                    $host=gaHost($stream['webStreamData']['defaultUri']??'');
                    if (!$host||!isset($wanted[$host])) continue;
                    $id=basename($stream['name']??'');
                    if (ctype_digit($id)) $streams[$host][$id]=$property;
                }
            } catch (Throwable $e) {$partial=true;}
        }
    }
    return [$streams,$partial];
}
function gaReport(string $property,string $stream,string $token): array {
    $request=[
        'dateRanges'=>[['startDate'=>'180daysAgo','endDate'=>'yesterday']],
        'dimensions'=>[['name'=>'date']],
        'metrics'=>array_map(static fn($name)=>['name'=>$name],['sessions','screenPageViews','engagedSessions','keyEvents']),
        'dimensionFilter'=>['filter'=>['fieldName'=>'streamId','stringFilter'=>['matchType'=>'EXACT','value'=>$stream]]]
    ];
    $out=scRequest('https://analyticsdata.googleapis.com/v1beta/'.$property.':runReport',$token,json_encode($request,JSON_THROW_ON_ERROR));
    $end=new DateTimeImmutable('yesterday',new DateTimeZone($out['metadata']['timeZone']??'UTC'));
    $days=[];
    foreach ($out['rows']??[] as $row) {
        $date=DateTimeImmutable::createFromFormat('!Ymd',$row['dimensionValues'][0]['value']);
        $days[$date->format('Y-m-d')]=array_map('floatval',array_column($row['metricValues'],'value'));
    }
    return ['end'=>$end->format('Y-m-d'),'days'=>$days,'checked'=>time()];
}
function gaSync(PDO $p,bool $force): array {
    $lock=fopen(scDirectory().'analytics.lock','c');
    if (!$lock||!flock($lock,LOCK_EX|LOCK_NB)) throw new RuntimeException('Busy');
    try {
        $last=gaState();
        if (!$force&&time()-($last['checked']??0)<86400) return $last;
        $token=scOAuthExchange(['grant_type'=>'refresh_token','refresh_token'=>trim((string)file_get_contents(gaRefreshPath()))])['access_token'];
        $sites=[];
        foreach ($p->query('SELECT id,data FROM ace_business') as $row) {
            $d=json_decode($row['data'],true);
            $sites[$row['id']]=gaHost(trim($d['url']??'')?:($d['website']??''));
        }
        [$streams,$partial]=gaStreams($token,array_flip($sites));
        $results=[];$reports=[];
        foreach ($sites as $id=>$host) {
            $matches=$streams[$host]??[];
            $item=['host'=>$host];
            if (!$host) $item['status']='No website';
            elseif (!$matches) $item['status']=$partial?'Access incomplete':'No matching stream';
            elseif (count($matches)>1) $item['status']='Multiple streams';
            else {
                $stream=(string)array_key_first($matches);
                $item['stream']=$stream;
                try {
                    $reports[$stream]??=gaReport($matches[$stream],$stream,$token);
                    $item+=$reports[$stream];
                    $item['status']=$item['days']?'Connected':'No traffic';
                } catch (Throwable $e) {
                    $item['status']='Report failed';
                    $prior=$last['results'][$id]??[];
                    if (($prior['stream']??null)===$stream&&($prior['host']??null)===$host) $item+=$prior;
                }
            }
            $results[$id]=$item;
        }
        $file=gaCachePath();
        $content=json_encode(['checked'=>time(),'results'=>$results,'partial'=>$partial],JSON_THROW_ON_ERROR);
        if (file_put_contents($file.'.tmp',$content,LOCK_EX)!==strlen($content)||!rename($file.'.tmp',$file)) throw new RuntimeException('Cannot save report');
        return gaState();
    } finally {fclose($lock);}
}
