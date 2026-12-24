<?php
declare(strict_types=1);

const SC_SCOPE='https://www.googleapis.com/auth/webmasters.readonly';
const SC_CALLBACK='https://workspace.acewebpro.com/oauth-return.html';
function scClientPath(): string {return scDirectory().'config/google-oauth.json';}
function scRefreshPath(): string {return scDirectory().'config/google-refresh.secret';}
function scClient(): array {
    $web=json_decode((string)@file_get_contents(scClientPath()),true)['web']??[];
    if (empty($web['client_id']) || empty($web['client_secret'])) throw new RuntimeException('Missing Google web client.');
    return ['client_id'=>$web['client_id'],'client_secret'=>$web['client_secret']];
}
function scOAuthStart(bool $ga=false,bool $gbp=false): string {
    $client=scClient();
    $state=($gbp?'gbp-':($ga?'ga-':'')).bin2hex(random_bytes(32));
    $verifier=bin2hex(random_bytes(48));
    $_SESSION['scOAuth']=['gbp'=>$gbp,'ga'=>$ga,'state'=>$state,'verifier'=>$verifier,'expires'=>time()+600];
    return 'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
        'client_id'=>$client['client_id'],'redirect_uri'=>SC_CALLBACK,'scope'=>($gbp?GBP_SCOPE:($ga?GA_SCOPE:SC_SCOPE)),
        'access_type'=>'offline','prompt'=>'select_account consent','response_type'=>'code',
        'state'=>$state,'code_challenge_method'=>'S256',
        'code_challenge'=>rtrim(strtr(base64_encode(hash('sha256',$verifier,true)),'+/','-_'),'=')
    ]);
}
function scOAuthExchange(array $args): array {
    $tokens=scRequest(SC_TOKEN,'',http_build_query(scClient()+$args));
    if (empty($tokens['access_token'])) throw new RuntimeException('Missing Google token.');
    return $tokens;
}
function scOAuthFinish(array $request): void {
    $session=$_SESSION['scOAuth']??null;
    if (!$session || time()>$session['expires'] || !hash_equals($session['state'],(string)($request['state']??'')) || empty($request['code'])) {
        throw new RuntimeException('Invalid authorization response.');
    }
    unset($_SESSION['scOAuth']);
    $tokens=scOAuthExchange(['code'=>$request['code'],'code_verifier'=>$session['verifier'],
        'grant_type'=>'authorization_code','redirect_uri'=>SC_CALLBACK]);
    $gbp=$session['gbp']??false;
    $ga=$session['ga']??false;
    if (empty($tokens['refresh_token'])) throw new RuntimeException('refresh');
    if (!in_array($gbp?GBP_SCOPE:($ga?GA_SCOPE:SC_SCOPE),explode(' ',$tokens['scope']??''),true)) throw new RuntimeException('Missing read access.');
    if ($gbp) {
        try {scRequest(GBP_ACCOUNTS.'?pageSize=1',$tokens['access_token']);}
        catch (Throwable $e) {
            throw new RuntimeException(match ($e->getCode()) {
                1001=>'disabled',429=>'quota',403=>'forbidden',401=>'permission',default=>'unavailable'
            });
        }
    } else scRequest($ga?GA_ADMIN.'accountSummaries?pageSize=1':SC_API,$tokens['access_token']);
    $path=$gbp?gbpPath():($ga?gaRefreshPath():scRefreshPath());
    if ($ga) {
        $lock=fopen(scDirectory().'analytics.lock','c');
        if (!$lock||!flock($lock,LOCK_EX|LOCK_NB)) throw new RuntimeException('Sync busy.');
        if (is_file(gaCachePath())&&!unlink(gaCachePath())) throw new RuntimeException('Cannot clear previous reports.');
    }
    $temp=$path.'.'.bin2hex(random_bytes(12));
    $mask=umask(0077);
    try {
        if (file_put_contents($temp,$tokens['refresh_token'],LOCK_EX)!==strlen($tokens['refresh_token']) || !rename($temp,$path))
            throw new RuntimeException('Private storage unavailable.');
    } finally {
        umask($mask);
        if (is_file($temp)) unlink($temp);
    }
}
