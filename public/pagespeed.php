<?php
declare(strict_types=1);

// Only send public homepage origins to Google, never paths, credentials or query strings.
function psiOrigin(array $data): string {
    $raw=trim($data['url']??'')?:trim($data['website']??'');
    if (!$raw || preg_match('~[\s\\\\]~',$raw)) return '';
    $parts=parse_url(preg_match('~^https?://~i',$raw)?$raw:'https://'.$raw);
    $host=strtolower($parts['host']??'');
    if (!$host || isset($parts['user']) || isset($parts['pass']) || isset($parts['port'])
        || !filter_var($host,FILTER_VALIDATE_DOMAIN,FILTER_FLAG_HOSTNAME)
        || !preg_match('/\.[a-z][a-z0-9-]+$/D',$host)
        || preg_match('/\.(localhost|local|test|internal|invalid|example|onion)$/D',$host)) return '';
    return strtolower($parts['scheme']).'://'.$host.'/';
}
function psiKey(): string {
    return trim(getenv('ACE_PAGESPEED_KEY')?:(string)@file_get_contents(scDirectory().'config/pagespeed.secret'));
}
function psiPauseFile(): string {
    return scDirectory().'pagespeed/pause-'.hash('sha256',psiKey()).'.txt';
}
function psiPausedUntil(): int {
    return (int)@file_get_contents(psiPauseFile());
}
function psiCache(string $origin): string {
    return scDirectory().'pagespeed/'.hash('sha256',$origin).'.json';
}
function psiRead(string $origin): array {
    if (!$origin) return [];
    $item=json_decode((string)@file_get_contents(psiCache($origin)),true)?:[];
    if (($item['version']??0)<2) $item['next']=0;
    return $item;
}
function psiState(array $rows): array {
    $items=[];
    foreach ($rows as $r) {
        $origin=psiOrigin($r['data']);
        $items[$r['id']]=['origin'=>$origin]+psiRead($origin);
    }
    return ['pausedUntil'=>psiPausedUntil(),'keyed'=>psiKey()!=='','items'=>$items];
}
// Store only actionable findings from this device's Lighthouse report.
function psiRecommendations(array $audits): array {
    $actions=[
        'render-blocking-insight'=>'Defer noncritical scripts and inline critical CSS.',
        'render-blocking-resources'=>'Defer noncritical scripts and inline critical CSS.',
        'image-delivery-insight'=>'Resize oversized images and serve compressed WebP or AVIF files.',
        'uses-optimized-images'=>'Compress large images before serving them.',
        'uses-responsive-images'=>'Use responsive image sizes for the displayed width.',
        'unused-javascript'=>'Remove unused scripts or load them only when needed.',
        'unused-css-rules'=>'Remove unused CSS and split large stylesheets by page.',
        'server-response-time'=>'Check page caching and slow server requests.',
        'document-latency-insight'=>'Check redirects, server response time and HTML compression.',
        'font-display-insight'=>'Use font-display: swap or optional for web fonts.',
        'lcp-discovery-insight'=>'Load the main image early and avoid lazy-loading it.',
        'cache-insight'=>'Increase cache lifetimes for versioned static files.',
        'bootup-time'=>'Reduce JavaScript execution by delaying nonessential widgets.',
        'layout-shifts'=>'Reserve space for images and dynamically inserted content.',
        'uses-text-compression'=>'Enable Brotli or gzip for text assets.'
    ];
    $ranked=[];
    foreach ($actions as $id=>$action) {
        $a=$audits[$id]??[];
        if (!is_numeric($a['score']??null)||$a['score']>=1) continue;
        $ms=max(0,(int)($a['details']['overallSavingsMs']??0),
            (int)($a['metricSavings']['LCP']??0),(int)($a['metricSavings']['FCP']??0));
        $ranked[$action]=max($ranked[$action]??0,$ms);
    }
    arsort($ranked);
    return array_slice(array_keys($ranked),0,3);
}
function psiMeasure(string $origin,array $previous): array {
    $multi=curl_multi_init();
    $handles=[];
    $key=psiKey();
    foreach (['mobile','desktop'] as $device) {
        $params=['url'=>$origin,'strategy'=>$device,'category'=>'performance'];
        if ($key!=='') $params['key']=$key;
        $ch=curl_init('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?'.http_build_query($params).'&category=accessibility&category=best-practices&category=seo');
        curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>6,CURLOPT_TIMEOUT=>55]);
        curl_multi_add_handle($multi,$ch);
        $handles[$device]=$ch;
    }
    do {
        $status=curl_multi_exec($multi,$active);
        if ($active&&$status===CURLM_OK&&curl_multi_select($multi,1.0)===-1) usleep(10000);
    } while ($active&&$status===CURLM_OK);
    $now=time();
    $report=['version'=>2,'attempted'=>$now,'next'=>$now+86400];
    foreach ($handles as $device=>$ch) {
        $code=curl_getinfo($ch,CURLINFO_HTTP_CODE);
        $result=json_decode((string)curl_multi_getcontent($ch),true)['lighthouseResult']??[];
        $score=$result['categories']['performance']['score']??null;
        if ($code===200 && empty($result['runtimeError']) && is_numeric($score) && $score>=0 && $score<=1) {
            $audit=['score'=>(int)round(100*$score),'checked'=>$now];
            $audit['recommendations']=psiRecommendations($result['audits']??[]);
            $prior=$previous[$device]??[];
            if (isset($prior['score'])) {
                $audit['history']=array_slice(array_merge($prior['history']??[],[$prior['score']]),-7);
            }
            foreach (['accessibility','best-practices','seo'] as $category) {
                $value=$result['categories'][$category]['score']??null;
                if (is_numeric($value)&&$value>=0&&$value<=1) $audit[$category]=(int)round(100*$value);
            }
            $image=$result['audits']['final-screenshot']['details']['data']??'';
            $file=psiCache($origin).'.'.$device;
            if (is_string($image)&&strlen($image)<2000000&&preg_match('~^data:image/(jpeg|png|webp);base64,~',$image,$match)) {
                $bytes=base64_decode(substr($image,strlen($match[0])),true);
                if ($bytes && file_put_contents($file.'.tmp',$bytes,LOCK_EX)===strlen($bytes)&&rename($file.'.tmp',$file)) {
                    $audit['preview']=$match[1];
                }
            }
            if (!isset($audit['preview'])&&is_file($file)) unlink($file);
            $report[$device]=$audit;
        } else {
            $reason=match ($code) {
                429=>$key===''?'Google quota reached without a PageSpeed key':'PageSpeed API quota reached',403,401=>'Check PageSpeed API access',
                400=>'Check API key or URL',0=>'Connection or timeout error',default=>'PageSpeed test failed'
            };
            if ($code===429) {
                $report['pausedUntil']=$now+900;
                file_put_contents(psiPauseFile(),(string)$report['pausedUntil'],LOCK_EX);
            }
            $report[$device]=['error'=>$reason]+($previous[$device]??[]);
            $report['next']=$report['pausedUntil']??($now+3600);
        }
        curl_multi_remove_handle($multi,$ch);
    }
    curl_multi_close($multi);
    return $report;
}
function psiCheck(string $origin,bool $force=false): array {
    if (!$origin) throw new RuntimeException('Missing public URL');
    $file=psiCache($origin);
    $dir=dirname($file);
    if (!is_dir($dir)&&!@mkdir($dir,0700,true)&&!is_dir($dir)) throw new RuntimeException('Storage unavailable');
    $lock=fopen($file.'.lock','c');
    if (!$lock||!flock($lock,LOCK_EX|LOCK_NB)) return ['running'=>true]+psiRead($origin);
    try {
        $current=psiRead($origin);
        if (($current['attempted']??0)+60>time()||(!$force&&($current['next']??0)>time())) return $current;
        $until=psiPausedUntil();
        if ($until>time()) return ['pausedUntil'=>$until]+$current;
        $report=psiMeasure($origin,$current);
        $json=json_encode($report,JSON_THROW_ON_ERROR);
        if (file_put_contents($file.'.tmp',$json)!==strlen($json)||!rename($file.'.tmp',$file)) throw new RuntimeException('Storage unavailable');
        return $report;
    } finally {flock($lock,LOCK_UN);fclose($lock);}
}
