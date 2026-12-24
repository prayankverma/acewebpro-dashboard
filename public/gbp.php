<?php
declare(strict_types=1);
const GBP_SCOPE='https://www.googleapis.com/auth/business.manage';
const GBP_ACCOUNTS='https://mybusinessaccountmanagement.googleapis.com/v1/accounts';
const GBP_INFO='https://mybusinessbusinessinformation.googleapis.com/v1/';
const GBP_FIELDS='name,title,phoneNumbers,websiteUri,storefrontAddress,regularHours,categories,metadata,openInfo';
function gbpPath(): string {return scDirectory().'config/business-profile.secret';}
function gbpTrackingPath(): string {return scDirectory().'gbp-enabled.secret';}
function gbpEnabled(): bool {return @file_get_contents(gbpTrackingPath())==='1';}
function gbpConfig(): array {
    $enabled=gbpEnabled();
    return ['enabled'=>$enabled,'configured'=>$enabled && is_readable(gbpPath()),'oauthReady'=>is_readable(scClientPath())];
}
function gbpPages(string $url,string $key,string $token,array $params=[]): Generator {
    do {
        $page=scRequest($url.'?'.http_build_query($params),$token);
        foreach ($page[$key]??[] as $entry) yield $entry;
        $params['pageToken']=$page['nextPageToken']??'';
    } while ($params['pageToken']!=='');
}
function gbpMatch(array $business,array $locations): array {
    $listing=trim($business['listing']??'');
    $host=gaHost(trim($business['website']??'')?:trim($business['url']??'')?:($business['gWeb']??''));
    $title=trim($business['gName']??'')?:trim($business['name']??'');
    $matches=[];
    foreach ($locations as $key=>$location) {
        $site=gaHost($location['websiteUri']??'');
        if ($listing!=='') {
            if (in_array($listing,[$key,basename($key),$location['metadata']['placeId']??''],true)) $matches[$key]=$location;
        } elseif ($host!==''&&$host===$site) $matches[$key]=$location;
        elseif ((!$host||!$site)&&$title!==''&&strcasecmp(trim($location['title']??''),$title)===0) $matches[$key]=$location;
    }
    return $matches;
}
// Independent GET requests. A failed verification or review lookup must not hide the profile.
function gbpGetDetails(array $urls,string $token): array {
    $results=[];
    foreach (array_chunk($urls,8,true) as $chunk) {
        $multi=curl_multi_init();
        $handles=[];
        foreach ($chunk as $key=>$url) {
            $ch=curl_init($url);
            curl_setopt_array($ch,[CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$token],CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>10]);
            curl_multi_add_handle($multi,$ch);
            $handles[$key]=$ch;
        }
        do {
            $status=curl_multi_exec($multi,$active);
            if ($active&&$status===CURLM_OK&&curl_multi_select($multi,1.0)===-1) usleep(10000);
        } while ($active&&$status===CURLM_OK);
        foreach ($handles as $key=>$ch) {
            if (curl_getinfo($ch,CURLINFO_HTTP_CODE)===200) $results[$key]=json_decode((string)curl_multi_getcontent($ch),true);
            curl_multi_remove_handle($multi,$ch);
        }
        curl_multi_close($multi);
    }
    return $results;
}
function gbpSync(PDO $p): array {
    $token=scOAuthExchange(['grant_type'=>'refresh_token','refresh_token'=>trim((string)file_get_contents(gbpPath()))])['access_token'];
    $locations=[];$parents=[];$partial=false;$accounts=[];
    foreach (gbpPages(GBP_ACCOUNTS,'accounts',$token,['pageSize'=>20]) as $a) $accounts[$a['name']]=$a;
    foreach ($accounts as $name=>$a) {
        if (!in_array($a['type']??'',['ORGANIZATION','USER_GROUP'],true)) continue;
        try {
            foreach (gbpPages(GBP_ACCOUNTS,'accounts',$token,['parentAccount'=>$name]) as $child) $accounts[$child['name']]=$child;
        } catch (Throwable $e) {$partial=true;}
    }
    foreach ($accounts as $name=>$a) {
        if (!preg_match('~^accounts/[0-9]+$~D',$name)||in_array($a['type']??'',['ORGANIZATION','USER_GROUP'],true)) continue;
        try {
            foreach (gbpPages(GBP_INFO.$name.'/locations','locations',$token,['pageSize'=>100,'readMask'=>GBP_FIELDS]) as $loc) {
                $key=$loc['name']??'';
                if (!preg_match('~^locations/[0-9]+$~D',$key)) continue;
                $locations[$key]=$loc;
                $parents[$key]=$name;
            }
        } catch (Throwable $e) {$partial=true;}
    }
    $results=[];$urls=[];$matched=[];
    foreach ($p->query('SELECT id,data FROM ace_business') as $row) {
        $id=$row['id'];
        $d=json_decode($row['data'],true);
        $matches=gbpMatch($d,$locations);
        if (count($matches)!==1) {
            $results[$id]=['status'=>$matches?'Multiple matches':($partial?'Access incomplete':'No match')];
            continue;
        }
        $key=array_key_first($matches);
        $matched[$id]=$key;
        $urls[$key.'/verification']='https://mybusinessverifications.googleapis.com/v1/'.$key.'/VoiceOfMerchantState';
        $urls[$key.'/changes']=GBP_INFO.$key.':getGoogleUpdated?readMask='.rawurlencode(GBP_FIELDS);
        $urls[$key.'/reviews']='https://mybusiness.googleapis.com/v4/'.$parents[$key].'/'.$key.'/reviews?pageSize=1&fields=averageRating,totalReviewCount';
    }
    $details=gbpGetDetails($urls,$token);
    foreach ($matched as $id=>$key) {
        $changes=$details[$key.'/changes']??null;
        $profile=$changes['location']??$locations[$key];
        $results[$id]=[
            'status'=>'Matched','location'=>$key,'profile'=>array_intersect_key($profile,array_flip(explode(',',GBP_FIELDS))),
            'publicView'=>isset($changes['location']),'pending'=>$changes===null?null:($changes['pendingMask']??''),
            'differences'=>$changes['diffMask']??'','verification'=>$details[$key.'/verification']??null,
            'reviews'=>$details[$key.'/reviews']??null
        ];
    }
    return ['checked'=>time(),'results'=>$results,'partial'=>$partial];
}
