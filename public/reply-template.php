<?php
declare(strict_types=1);

// Darken very light accents until white button text has sufficient contrast.
function replyAccent(string $color):string {
    if(!preg_match('/^#[0-9a-f]{6}$/iD',$color))return '#061a37';
    $rgb=array_map('hexdec',str_split(substr($color,1),2));
    while(true){
        $linear=array_map(static fn($v)=>$v<=10?$v/3294.6:(($v/255+.055)/1.055)**2.4,$rgb);
        if(.2126*$linear[0]+.7152*$linear[1]+.0722*$linear[2]<=.183)return sprintf('#%02x%02x%02x',...$rgb);
        $rgb=array_map(static fn($v)=>(int)floor($v*.94),$rgb);
    }
}
function replyLogoColor(string $logo):string {
    $fallback='#061a37';
    if(!$logo||!function_exists('imagecreatefromstring'))return $fallback;
    $image=@imagecreatefromstring(base64_decode($logo));
    if(!$image)return $fallback;
    $bins=[];
    for($y=0;$y<imagesy($image);$y+=2){
        for($x=0;$x<imagesx($image);$x+=2){
            $pixel=imagecolorsforindex($image,imagecolorat($image,$x,$y));
            if($pixel['alpha']>45)continue;
            $rgb=[$pixel['red'],$pixel['green'],$pixel['blue']];
            $spread=max($rgb)-min($rgb);
            if($spread<32)continue;
            $key=implode('-',array_map(static fn($v)=>$v>>5,$rgb));
            $bins[$key]??=[0,$rgb];
            $bins[$key][0]+=$spread;
        }
    }
    if(!$bins)return $fallback;
    $winner=max($bins);
    return replyAccent(sprintf('#%02x%02x%02x',...$winner[1]));
}
function replyLink(string $raw,array $domains=[]):string {
    $raw=trim($raw);
    if(!$raw||preg_match('~[[:space:]]~',$raw)||str_contains($raw,chr(92)))return '';
    if(!preg_match('~^https?://~i',$raw))$raw='https://'.$raw;
    if(!filter_var($raw,FILTER_VALIDATE_URL))return '';
    $u=parse_url($raw);
    if(!$u||isset($u['user'])||isset($u['pass'])||empty($u['host']))return '';
    if(!$domains)return $raw;
    $host=preg_replace('/^(www|m|mobile)\./','',strtolower($u['host']));
    $path=rtrim($u['path']??'','/');
    if(!$path||!in_array($host,$domains,true)||isset($u['port']))return '';
    if($host==='facebook.com'&&$path==='/profile.php'){
        parse_str($u['query']??'',$params);
        if(!is_string($params['id']??null)||!ctype_digit($params['id']))return '';
        $path.='?id='.$params['id'];
    }
    return 'https://'.$host.$path;
}
function replyBrand(array $d,string $color):array {
    return ['business'=>trim($d['name']),'logo'=>$d['companyLogo']??'',
        'reply'=>filter_var(trim($d['email']??''),FILTER_VALIDATE_EMAIL)?:'',
        'color'=>$color?:replyLogoColor($d['companyLogo']??''),'data'=>$d];
}
function replyMarkup(array $brand,string $body):string {
    $e=static fn($v)=>htmlspecialchars((string)$v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
    $d=$brand['data'];
    $color=replyAccent($brand['color']);
    $name=$e($brand['business']);
    $website=replyLink($d['url']??'')?:replyLink($d['website']??'');
    $logo=$brand['logo']?'<img src="cid:business-logo" width="150" alt="'.$name.'" style="display:block;margin:auto;max-width:100%;height:auto">':$name;
    $cta=$website?'<a href="'.$e($website).'" style="display:inline-block;background-color:'.$color.';padding:9px 16px;border-radius:6px;color:#fff;font:bold 14px/20px Arial,sans-serif;text-decoration:none">Visit our website &rarr;</a>':'';
    $links='';
    $platforms=['Facebook'=>['facebook.com','fb.com'],'Instagram'=>['instagram.com'],'LinkedIn'=>['linkedin.com'],'YouTube'=>['youtube.com'],'X'=>['x.com','twitter.com'],'TikTok'=>['tiktok.com']];
    foreach($platforms as $label=>$domains){
        $url=replyLink($d[$label.'_url']??'',$domains);
        if($url)$links.='<a href="'.$e($url).'" style="display:inline-block;padding:5px 8px;color:'.$color.';font-weight:bold">'.$label.'</a>';
    }
    // Only publish the company's contact details, never the submitter's.
    $phone=trim($d['phone']??'');
    $digits=preg_replace('/[^0-9]/','',$phone);
    $contacts=[];
    if(strlen($digits)>=5 && strlen($digits)<=15){
        $tel=(str_starts_with($phone,'+')?'+':'').$digits;
        $contacts[]=['Call us','&#9742;','tel:'.$tel,$phone];
    }
    if($brand['reply']){
        $contacts[]=['Email us','&#9993;','mailto:'.$brand['reply'],$brand['reply']];
    }
    $contact='';
    if($contacts){
        $contact='<tr><td style="padding:0 6% 24px"><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f5f7fa;border:1px solid #e0e6ed;border-radius:12px">';
        foreach($contacts as $i=>[$label,$symbol,$href,$value]){
            $line=$i?'border-top:1px solid #dce3ec;':'';
            $contact.='<tr><td width="46" align="center" style="'.$line.'font:22px Arial;color:'.$color.'">'.$symbol.'</td>'
                .'<td style="'.$line.'padding:0 12px 0 0"><a href="'.$e($href).'" style="display:block;padding:12px 0;text-decoration:none;color:'.$color.'">'
                .'<span style="display:block;color:#111;font:13px/18px Arial,sans-serif">'.$label.'</span>'
                .'<strong style="display:block;font:bold 16px/23px Arial,sans-serif;overflow-wrap:anywhere;word-break:break-word">'.$e($value).'</strong></a></td></tr>';
        }
        $contact.='</table></td></tr>';
    }
    $message=nl2br($e($body),false);
    $year=date('Y');
    return <<<HTML
<div style="background:#eef2f6;padding:20px 8px">
<table role="presentation" align="center" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:auto;background:white;border-radius:14px;border-top:5px solid $color;color:#111;font:16px/1.6 Arial,sans-serif;overflow-wrap:anywhere">
<tr><td align="center" style="padding:24px;border-bottom:1px solid #e1e5ea;font:bold 22px Arial;color:$color">$logo</td></tr>
<tr><td align="center" style="padding:24px 6%">
<div style="width:46px;line-height:46px;border-radius:50%;background:#dcf6e4;color:#116238;font-size:26px;font-weight:bold;margin:auto">&#10003;</div>
<h1 style="font:bold 26px/1.25 Arial,sans-serif;letter-spacing:-0.5px;margin:14px 0 22px">Thank you for reaching out!</h1>
<div data-reply-body style="text-align:left;line-height:1.65;margin-bottom:22px;white-space:normal">$message</div>
$cta
</td></tr>
$contact
<tr><td align="center" style="border-top:1px solid #e1e5ea;padding:14px 8px 18px;font-size:14px">
<div>$links</div><div style="padding-top:6px;font-size:12px">&copy; $year $name</div>
</td></tr></table></div>
HTML;
}
