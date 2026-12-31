<?php
declare(strict_types=1);
ini_set('display_errors', '0');
// Use a separate URL from cached static copies of the dashboard bundle.
if (isset($_GET['dashboardScript'])) {
    header('Content-Type: application/javascript; charset=utf-8');
    header('Cache-Control: no-cache, must-revalidate');
    readfile(__DIR__ . '/app.js');
    exit;
}
// Hostinger publishes public/ alone. Keep configuration outside public_html.
$splitLayout = basename(dirname(__DIR__)) === 'public_html';
$hostStorage = dirname(__DIR__, $splitLayout ? 2 : 3) . '/ace_private/';
define('STORAGE', $splitLayout ? $hostStorage : __DIR__ . '/../private/');
$connector = $splitLayout ? $hostStorage . 'config/database.php' : dirname(__DIR__) . '/database.php';
$managed = is_file($connector);
$mysql = $managed || (bool) getenv('ACE_MYSQL_DSN');
if ($managed) {
    $tokenPath = $hostStorage . 'hostinger.token';
    if (is_readable($tokenPath))
        putenv('ACE_HOSTINGER_TOKEN=' . trim(file_get_contents($tokenPath)));
}
$local = PHP_SAPI === 'cli-server';
if ($local && !preg_match('/^(localhost|127\.0\.0\.1)(:[0-9]+)?$/D', $_SERVER['HTTP_HOST'] ?? '')) {
    http_response_code(403);
    exit;
}
if (!$local && PHP_SAPI !== 'cli' && empty($_SERVER['HTTPS'])) {
    http_response_code(403);
    exit('Use HTTPS.');
}
function db(): PDO
{
    global $mysql, $managed, $connector, $local;
    if ($managed) {
        $pdo = require $connector;
        if (!($pdo instanceof PDO) || $pdo->query('SELECT DATABASE()')->fetchColumn() !== 'u939980969_workspace')
            throw new RuntimeException('Check workspace database');
        return $pdo;
    }
    if (!$local && !$mysql && PHP_SAPI !== 'cli')
        throw new RuntimeException('Missing production connector');
    $pdo = $mysql ? new PDO(getenv('ACE_MYSQL_DSN'), getenv('ACE_USER'), getenv('ACE_PASSWORD')) : new PDO('sqlite:' . (getenv('ACE_DB') ?: STORAGE) . '/ace.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    if (!$mysql)
        $pdo->exec('PRAGMA busy_timeout=5000');
    return $pdo;
}
require_once STORAGE . 'portfolio.php';
require_once __DIR__ . '/accounts.php';
require_once __DIR__.'/search-console.php';
require_once __DIR__.'/ga4.php';
require_once __DIR__.'/gbp.php';
require_once __DIR__.'/pagespeed.php';
if (PHP_SAPI==='cli' && ($argv[1]??'')==='pagespeed') {
    $failed=0;
    $sites=[];
    foreach (db()->query('SELECT data FROM ace_business') as $row) {
        $origin=psiOrigin(json_decode($row['data'],true));
        if ($origin) $sites[$origin]=true;
    }
    foreach ($sites as $origin=>$_) {
        if (psiPausedUntil()>time()) {echo "PageSpeed rate limited. Remaining checks paused.".PHP_EOL;exit(1);}
        try {
            $report=psiCheck($origin);
            if (isset($report['mobile']['error'])||isset($report['desktop']['error'])) $failed++;
        } catch (Throwable $e) {$failed++;}
    }
    echo count($sites)." sites, ".$failed." with errors.".PHP_EOL;
    exit($failed?1:0);
}
if (PHP_SAPI==='cli' && ($argv[1]??'')==='analytics') {
    try {
        $state=gaSync(db(),true);
        echo json_encode(array_count_values(array_column($state['results'],'status'))).PHP_EOL;
        exit($state['partial']||in_array('Report failed',array_column($state['results'],'status'),true)?1:0);
    } catch (Throwable $e) {fwrite(STDERR,"Analytics sync failed.".PHP_EOL);exit(1);}
}
if (PHP_SAPI==='cli' && ($argv[1]??'')==='search-console') {
    try {
        $state=scSync(db(),true);
        echo json_encode(array_count_values($state['results'])).PHP_EOL;
        exit(in_array('Sync failed',$state['results'],true)?1:0);
    } catch (Throwable $e) {
        fwrite(STDERR,"Search Console sync failed. Check credentials, API access and database.".PHP_EOL);
        exit(1);
    }
}
if (PHP_SAPI === 'cli') {
    if (($argv[1] ?? '') === 'sync') {
        try {
            $result = portfolio(db(), 'sync');
            if ($result['error'])
                throw new PortfolioError($result['error']);
            echo count($result['domains']) . " domains synced.\n";
            exit(0);
        } catch (Throwable $e) {
            fwrite(STDERR, ($e instanceof PortfolioError ? $e->getMessage() : 'Sync failed. Check database configuration.') . "\n");
            exit(1);
        }
    }
    if (($argv[1] ?? '') !== 'setup')
        exit("Use php public/index.php setup\n");
    $p = db();
    $auto = $mysql ? 'BIGINT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $p->exec("CREATE TABLE IF NOT EXISTS ace_admin(id INT PRIMARY KEY, hash VARCHAR(255) NOT NULL, attempts INT DEFAULT 0, until_time BIGINT DEFAULT 0)");
    $p->exec("CREATE TABLE IF NOT EXISTS ace_business(id CHAR(36) PRIMARY KEY, rev INT NOT NULL, data MEDIUMTEXT NOT NULL, modified BIGINT NOT NULL)");
    $p->exec("CREATE TABLE IF NOT EXISTS ace_log(seq $auto, business CHAR(36), fieldname VARCHAR(90), before_value TEXT, after_value TEXT, stamp BIGINT)");
    if ($p->query('SELECT COUNT(*) FROM ace_admin')->fetchColumn())
        exit("Already installed. Use your saved password.\n");
    $password = bin2hex(random_bytes(12));
    $p->beginTransaction();
    $p->prepare('INSERT INTO ace_admin(id,hash) VALUES(1,?)')->execute([password_hash($password, PASSWORD_DEFAULT)]);
    $ins = $p->prepare('INSERT INTO ace_business(id,rev,data,modified) VALUES(?,1,?,?)');
    $seed = json_decode(file_get_contents(STORAGE . 'seed.json'), true, 32, JSON_THROW_ON_ERROR);
    foreach ($seed as $i => $data)
        $ins->execute([bin2hex(random_bytes(18)), json_encode($data, JSON_THROW_ON_ERROR), time() * 1000 - $i]);
    $p->commit();
    exit("Admin password (save now): $password\n");
}
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
if (!isset($_GET['api'])) {
    header('Cache-Control: no-cache');
    $shell = file_get_contents(__DIR__ . '/shell.html');
    foreach (['style.css', 'tables.css'] as $asset) {
        $version = substr(hash_file('sha256', __DIR__ . '/' . $asset), 0, 12);
        $shell = preg_replace('/href="' . preg_quote($asset, '/') . '(?:\?[^"]*)?"/', 'href="' . $asset . '?v=' . $version . '"', $shell);
    }
    $scriptVersion = substr(hash_file('sha256', __DIR__ . '/app.js'), 0, 12);
    $shell = preg_replace('/src="app\.js(?:\?[^"]*)?"/', 'src="index.php?dashboardScript=' . $scriptVersion . '"', $shell);
    echo $shell;
    exit;
}
require_once __DIR__.'/leads.php';
require_once __DIR__.'/autoreply.php';
if(isset($_GET['metform'])){
    header('Content-Type: application/json');
    if($_SERVER['REQUEST_METHOD']!=='POST'){http_response_code(405);exit;}
    $key=$_SERVER['HTTP_X_ACE_LEAD']??'';
    if(!preg_match('/^[a-f0-9]{64}$/D',$key)){http_response_code(401);exit;}
    $raw=file_get_contents('php://input',false,null,0,65537);
    if(strlen($raw)>65536){http_response_code(413);exit;}
    $body=json_decode($raw,true,5);
    if(!is_array($body)){http_response_code(400);exit;}
    try {receiveLead(db(),$body,$key);}
    catch(Throwable $e){http_response_code(503);exit;}
}
ini_set('session.use_strict_mode', '1');
session_name($local ? 'AceLocal' : '__Host-ace');
session_set_cookie_params(['secure' => !$local, 'httponly' => true, 'samesite' => 'Strict', 'path' => '/']);
session_start();
header('Content-Type: application/json');
function reply($v)
{
    echo json_encode($v, JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fail($msg)
{
    global $p;
    if (isset($p) && $p->inTransaction())
        $p->rollBack();
    reply(['error' => $msg]);
}
try {
    if ($_SERVER['REQUEST_METHOD']==='GET' && isset($_GET['psiPreview'])) {
        $p=db();
        authorize($p,'list',[]);
        session_write_close();
        $device=$_GET['device']??'';
        if (!in_array($device,['mobile','desktop'],true)) {http_response_code(400);exit;}
        $stmt=$p->prepare('SELECT data FROM ace_business WHERE id=?');
        $stmt->execute([(string)$_GET['psiPreview']]);
        $raw=$stmt->fetchColumn();
        $origin=$raw?psiOrigin(json_decode($raw,true)):'';
        $format=psiRead($origin)[$device]['preview']??'';
        $file=psiCache($origin).'.'.$device;
        if (!in_array($format,['jpeg','png','webp'],true)||!is_file($file)) {http_response_code(404);exit;}
        header('Content-Type: image/'.$format);
        readfile($file);
        exit;
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_ACE'] ?? '') !== '1')
        fail('Invalid request');
    $b = json_decode(file_get_contents('php://input'), true, 12, JSON_THROW_ON_ERROR);
    $op = $b['op'] ?? '';
    if ($op === 'logout') {
        session_destroy();
        reply([]);
    }
    $p = db();
    $account = authorize($p, $op, $b);
    $modules=$account['me']['modules']??null;
    if($op==='gbpRead'&&!moduleAllowed($modules,4))fail('GMB access required.');
    if($op==='pageSpeed'&&!moduleAllowed($modules,13))fail('PageSpeed access required.');
    if ($op==='businessBackup') {
        if ($account['me']['role']!=='owner') fail('Owner access required.');
        require_once __DIR__.'/business-backups.php';
        businessBackup($p,$b,$mysql);
    }
    if(in_array($op,['replyGet','replyAll','replySave','replyRetry','replyTest'],true)){
        if($account['me']['role']!=='owner')fail('Owner access required.');
        autoSettings($p,$op,$b,$account['me']['email']);
    }
    if (in_array($op,['leadAlerts','leadList','leadKey','leadMark','leadBulk','leadConnections'],true)) {
        if ($account['me']['role']!=='owner') fail('Owner access required.');
        leadDashboard($p,$op,$b);
    }
    if ($op==='gbpTracking') {
        if ($account['me']['role']!=='owner' || !is_bool($b['enabled']??null)) fail('Invalid tracking request.');
        if (file_put_contents(gbpTrackingPath(),$b['enabled']?'1':'0',LOCK_EX)!==1) fail('Could not save tracking preference.');
        reply(['gbp'=>gbpConfig()]);
    }
    if (($op==='gbpRead'||$op==='gbpOAuthStart'||($op==='scOAuthFinish'&&!empty($_SESSION['scOAuth']['gbp'])))&&!gbpEnabled()) {
        fail('Automatic GMB tracking is off. Refresh to see saved details.');
    }
    if (in_array($op,['scOAuthStart','gaOAuthStart','gbpOAuthStart','scOAuthFinish'],true)) {
        if ($account['me']['role']!=='owner') fail('Only the workspace owner can connect Google.');
        try {
            if ($op!=='scOAuthFinish') reply(['url'=>scOAuthStart($op==='gaOAuthStart',$op==='gbpOAuthStart')]);
            scOAuthFinish($b);
            unset($_SESSION['gbpRead']);
            reply(['connected'=>true]);
        } catch (Throwable $e) {
            if ($op==='scOAuthFinish' && str_starts_with((string)($b['state']??''),'gbp-')) {
                $reason=match ($e->getMessage()) {
                    'Invalid authorization response.'=>'session',
                    'Private storage unavailable.'=>'storage',
                    'Missing read access.'=>'permission',
                    'disabled','quota','forbidden','permission','unavailable','refresh'=>$e->getMessage(),
                    default=>'exchange'
                };
                reply(['connected'=>false,'reason'=>$reason]);
            }
            fail('Google authorization failed. Check the web client and reconnect.');
        }
    }
    if ($op==='pageSpeed') {
        if (!in_array($account['me']['role'],['owner','editor'],true)) fail('Read-only access.');
        $stmt=$p->prepare('SELECT data FROM ace_business WHERE id=?');
        $stmt->execute([(string)($b['id']??'')]);
        $raw=$stmt->fetchColumn();
        if (!$raw||!($origin=psiOrigin(json_decode($raw,true)))) fail('A public website is required.');
        session_write_close();
        @set_time_limit(70);
        try {reply(['report'=>['origin'=>$origin]+psiCheck($origin,!empty($b['force']))]);}
        catch (Throwable $e) {fail('PageSpeed unavailable. Check PHP cURL and private storage.');}
    }
    if ($op==='gbpRead') {
        if (!is_readable(gbpPath())) fail('Connect Google Business Profile first.');
        if (time()-($_SESSION['gbpRead']??0)<30) fail('Wait 30 seconds before refreshing again.');
        $_SESSION['gbpRead']=time();
        session_write_close();
        try {reply(['report'=>gbpSync($p)]);}
        catch (Throwable $e) {fail('Could not load Business Profiles. Check API approval, permissions and the Google connection.');}
    }
    if (in_array($op,['gaSync','gaDue'],true)) {
        if ($account['me']['role']!=='owner') fail('Only the owner can sync Analytics.');
        if (!is_readable(gaRefreshPath())) fail('Connect Google Analytics first.');
        try {reply(['analytics'=>gaSync($p,$op==='gaSync')]);}
        catch (Throwable $e) {fail('Analytics sync failed. Check Google Analytics Admin API access and reconnect.');}
    }
    if (in_array($op,['scSync','scDue'],true)) {
        if ($account['me']['role']!=='owner') fail('Only the owner can sync.');
        if (!is_readable(scRefreshPath()) && !is_readable(scKey())) fail('Connect Google first.');
        try { scSync($p,$op==='scSync'); }
        catch (Throwable $e) { fail('Sync unavailable. Reconnect Google or check API access and sync status.'); }
    }
    if ($op === 'hostTest')
        reply(['count' => count(portfolioFetch())]);
    if (in_array($op, ['sync', 'dailyOn', 'dailyOff', 'due'], true))
        reply(['portfolio' => portfolio($p, $op)]);
    if ($op === 'save' || $op === 'delete') {
        if($modules!==null&&!array_intersect($modules,['1','2','3','4','7']))fail('No editable module selected.');
        $actor = trim($account['me']['name']) ?: ($account['me']['email'] ?: 'Administrator');
        if ($op === 'save') {
            // Upgrade existing logs before the write transaction. Older rows remain NULL.
            $fields = $mysql
                ? $p->query('SHOW COLUMNS FROM ace_log')->fetchAll(PDO::FETCH_COLUMN)
                : $p->query('PRAGMA table_info(ace_log)')->fetchAll(PDO::FETCH_COLUMN, 1);
            if (!in_array('changed_by', $fields, true)) {
                try {
                    $p->exec('ALTER TABLE ace_log ADD COLUMN changed_by VARCHAR(190) NULL');
                } catch (PDOException $e) {
                    // A concurrent first save may already have added the column.
                    $p->query('SELECT changed_by FROM ace_log WHERE 1=0');
                }
            }
        }
        $rows = $b['rows'];
        if (!is_array($rows) || count($rows) > 500)
            fail('Maximum 500 businesses per save.');
        $p->beginTransaction();
        $get = $p->prepare('SELECT * FROM ace_business WHERE id=?' . ($mysql ? ' FOR UPDATE' : ''));
        $log = $op === 'save' ? $p->prepare('INSERT INTO ace_log(business,fieldname,before_value,after_value,stamp,changed_by) VALUES(?,?,?,?,?,?)') : null;
        $managedFields=['gsc', 'scDate', 'scClicks', 'scViews', 'scPosition', 'scMap', 'scNotes'];
        if (is_readable(gaRefreshPath()) && is_readable(gaCachePath())) $managedFields[]='ga';
        foreach ($rows as $r) {
            $id = $r['id'];
            if (!preg_match('/^[a-f0-9-]{36}$/D', $id))
                fail('Invalid ID');
            $get->execute([$id]);
            $old = $get->fetch();
            if(!$old&&!moduleAllowed($modules,1))fail('Businesses access required.');
            if ((int) ($old['rev'] ?? 0) !== ($r['rev'] ?? -1))
                fail('Record changed. Reload before saving.');
            if ($op === 'delete') {
                $p->prepare('DELETE FROM ace_business WHERE id=?')->execute([$id]);
                $p->prepare('DELETE FROM ace_log WHERE business=?')->execute([$id]);
                continue;
            }
            $d = $r['data'];
            if (!is_array($d) || count($d) > 150 || trim($d['name'] ?? '') === '')
                fail('Business name required.');
            $prev = json_decode($old['data'] ?? '{}', true);
            if($modules!==null){
                if(array_key_exists('logo',$r)&&!moduleAllowed($modules,1))fail('Businesses access required.');
                // Merge only permitted changes into the complete stored record.
                $merged=$prev;
                foreach($prev as $key=>$value){
                    if(moduleAllowed($modules,7)&&preg_match('/^extraDomain[a-f0-9]{32}$/D',$key)&&!isset($d[$key]))unset($merged[$key]);
                }
                foreach($d as $key=>$value){
                    $section=moduleField((string)$key);
                    if($section!==null&&moduleAllowed($modules,$section)){
                        $merged[$key]=$value;
                    }elseif($value!==($prev[$key]??'')&&($value!==''||moduleRead($modules,(string)$key))){
                        fail('Module access required.');
                    }
                }
                $d=$merged;
            }
            // Preserve the stored Google fields, including during workbook imports.
            foreach ($managedFields as $key) {
                unset($d[$key]);
                if (array_key_exists($key, $prev)) {
                    $d[$key] = $prev[$key];
                }
            }
            $t = time() * 1000;
            $logo = $prev['companyLogo'] ?? '';
            unset($prev['companyLogo'], $d['companyLogo']);
            if (array_key_exists('logo', $r)) {
                $next = $r['logo'];
                if (!is_string($next) || strlen($next) > 130000)
                    fail('Invalid logo size.');
                if ($next !== '') {
                    $bytes = base64_decode($next, true);
                    $info = $bytes !== false ? @getimagesizefromstring($bytes) : false;
                    if (!$info || $info[2] !== IMAGETYPE_PNG || max($info[0], $info[1]) > 150 || min($info[0], $info[1]) < 1)
                        fail('Invalid logo.');
                    $next = base64_encode($bytes);
                }
                if ($old && $logo !== $next)
                    $log->execute([$id, 'companyLogo', $logo ? 'Uploaded' : 'None', $next ? ($logo ? 'Replaced' : 'Uploaded') : 'Removed', $t, $actor]);
                $logo = $next;
            }
            foreach ($d as $k => $v) {
                if (!preg_match('/^[a-zA-Z][a-zA-Z0-9_]{0,70}$/D', $k) || !is_string($v) || strlen($v) > 12000)
                    fail('Invalid or oversized field.');
            }
            if ($old)
                foreach (array_unique(array_merge(array_keys($prev), array_keys($d))) as $k) {
                    if (($prev[$k] ?? '') !== ($d[$k] ?? '') && $k !== 'ack')
                        $log->execute([$id, $k, $prev[$k] ?? '', $d[$k] ?? '', $t, $actor]);
                }
            if ($logo !== '')
                $d['companyLogo'] = $logo;
            $json = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            if ($old)
                $p->prepare('UPDATE ace_business SET rev=rev+1,data=?,modified=? WHERE id=?')->execute([$json, $t, $id]);
            else
                $p->prepare('INSERT INTO ace_business VALUES(?,1,?,?)')->execute([$id, $json, $t]);
        }
        $p->commit();
    }
    if($modules!==null&&moduleAllowed($modules,0))$account['businessCount']=(int)$p->query('SELECT COUNT(*) FROM ace_business')->fetchColumn();
    $rows = [];
    foreach ($p->query('SELECT * FROM ace_business ORDER BY modified DESC,id') as $r) {
        if($modules!==null&&!array_intersect($modules,['1','2','3','4','7','11','12','13']))continue;
        $data = json_decode($r['data'], true);
        if($modules!==null)$data=array_filter($data,static fn($key)=>moduleRead($modules,(string)$key),ARRAY_FILTER_USE_KEY);
        $logo = $data['companyLogo'] ?? '';
        unset($data['companyLogo']);
        $rows[$r['id']] = ['logo' => $logo, 'id' => $r['id'], 'rev' => (int) $r['rev'], 'data' => $data, 'time' => (int) $r['modified'], 'log' => []];
    }
    foreach ($p->query('SELECT * FROM ace_log ORDER BY seq DESC') as $l) {
        if($modules!==null){
            $section=moduleField($l['fieldname']);
            if($section===null||!moduleAllowed($modules,$section)||($section!==4&&!moduleAllowed($modules,9)))continue;
        }
        if (isset($rows[$l['business']]))
            $rows[$l['business']]['log'][] = [$l['fieldname'], $l['before_value'], $l['after_value'], (int) $l['stamp'], $l['changed_by'] ?? null];
    }
    $snapshot=moduleAllowed($modules,7)?portfolio($p):['domains'=>[]];
    if($account['me']['role']!=='owner'){
        // Keep unmatched domains and account configuration private.
        $linked=[];
        foreach($rows as $business){
            $data=$business['data'];
            $url=trim(($data['manualDomain']??'')?:($data['url']??'')?:($data['website']??''));
            $host=parse_url(preg_match('~^https?://~i',$url)?$url:'https://'.$url,PHP_URL_HOST);
            if($host)$linked[preg_replace('/^www\./','',strtolower(rtrim($host,'.')))]=true;
            foreach($data as $k=>$v){
                if(preg_match('/^extraDomain[a-f0-9]{32}$/D',$k))$linked[explode(' | ',$v,2)[0]]=true;
            }
        }
        $snapshot=['domains'=>array_values(array_filter($snapshot['domains'],static fn($item)=>isset($linked[$item['domain']])))];
    }
    reply(['speed'=>moduleAllowed($modules,13)?psiState($rows):[],'gbp'=>moduleAllowed($modules,4)?gbpConfig():[],'analytics'=>moduleAllowed($modules,12)?gaState():[],'searchConsole'=>moduleAllowed($modules,11)?scState():[],'rows' => array_values($rows), 'portfolio' => $snapshot, 'account' => $account]);
} catch (PortfolioError $e) {
    fail($e->getMessage());
} catch (Throwable $e) {
    fail('Database request failed. Check the connector and setup.');
}

