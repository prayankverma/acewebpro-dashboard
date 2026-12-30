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
    $logo=$brand['logo']?'<img src="cid:business-logo" width="132" alt="'.$name.'" style="display:block;margin:0;max-width:100%;height:auto">':$name;
    $links='';
    $platforms=['Facebook'=>['facebook.com','fb.com'],'Instagram'=>['instagram.com'],'LinkedIn'=>['linkedin.com'],'YouTube'=>['youtube.com'],'X'=>['x.com','twitter.com'],'TikTok'=>['tiktok.com']];
    foreach($platforms as $label=>$domains){
        $url=replyLink($d[$label.'_url']??'',$domains);
        if($url)$links.='<a href="'.$e($url).'" style="display:inline-block;padding:5px 7px;color:#fff;text-decoration:underline;font-weight:bold">'.$label.'</a>';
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
    if($website){
        $domain=preg_replace('/^www\./i','',parse_url($website,PHP_URL_HOST));
        $contacts[]=['Visit website','&#127760;',$website,$domain];
    }
    $contact='';
    if($contacts){
        $contact='<tr><td align="center" style="padding:8px 4px;background:#f5f7fb;border-top:1px solid #e4e9f1;font-size:0">';
        foreach($contacts as [$label,$symbol,$href,$value]){
            $contact.='<a href="'.$e($href).'" aria-label="'.$label.' '.$e($value).'" style="display:inline-block;vertical-align:middle;max-width:100%;box-sizing:border-box;padding:7px 5px;font:12px/18px Arial,sans-serif;color:'.$color.';text-decoration:none;overflow-wrap:anywhere;word-break:break-word">'
                .'<span aria-hidden="true" style="font-size:13px">'.$symbol.'</span>&nbsp;'.$e($value).'</a>';
        }
        $contact.='</td></tr>';
    }
    $message='';
    foreach(preg_split('/\n[ \t]*\n+/',str_replace(["\r\n","\r"],"\n",trim($body))) as $paragraph){
        $gap=$message===''?0:14;
        $message.='<p style="margin:'.$gap.'px 0 0">'.nl2br($e($paragraph),false).'</p>';
    }
    $year=date('Y');
    $social=$links?'<div style="padding-bottom:6px">'.$links.'</div>':'';
    return <<<HTML
<div style="background:#edf1f6;padding:16px 8px">
<table role="presentation" align="center" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:auto;background:#fff;border-radius:14px;color:#111;font:16px/1.55 Arial,sans-serif;overflow-wrap:anywhere">
<tr><td style="padding:20px 6%;border-bottom:1px solid #e4e9f1">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
<td width="48%" style="font:bold 18px Arial,sans-serif;color:$color">$logo</td>
<td align="right"><span style="display:inline-block;background:#e5f7ed;color:#14633d;padding:6px 10px;border-radius:20px;font:bold 12px/17px Arial,sans-serif">&#10003;&nbsp; Enquiry received</span></td>
</tr></table>
</td></tr>
<tr><td style="padding:26px 6% 28px">
<div style="width:38px;height:4px;background:$color;border-radius:3px;font-size:0;line-height:0">&nbsp;</div>
<h1 style="color:$color;font:bold 26px/1.2 Arial,sans-serif;letter-spacing:-0.6px;margin:12px 0 18px">Thank you for reaching out!</h1>
<div data-reply-body style="font:16px/1.55 Arial,sans-serif;color:#111">$message</div>
</td></tr>
$contact
<tr><td align="center" style="background:$color;border-radius:0 0 14px 14px;padding:14px 8px;color:#fff;font:12px/18px Arial,sans-serif">
$social
<div>&copy; $year $name</div>
</td></tr></table></div>
HTML;
}
