<?php
declare(strict_types=1);

function businessBackup(PDO $p, array $request, bool $mysql): void {
    $action = $request['action'] ?? '';
    $p->exec('CREATE TABLE IF NOT EXISTS ace_business_backups (
        id VARCHAR(32) PRIMARY KEY, stamp BIGINT NOT NULL, total INTEGER NOT NULL, payload LONGTEXT NOT NULL
    )');
    $p->exec(($mysql ? 'INSERT IGNORE' : 'INSERT OR IGNORE') .
        " INTO ace_business_backups (id,stamp,total,payload) VALUES ('weekly',0,0,'off')");
    if ($action === 'read') {
        $get = $p->prepare("SELECT stamp,payload FROM ace_business_backups WHERE id=? AND id <> 'weekly'");
        $get->execute([(string)($request['id'] ?? '')]);
        $row = $get->fetch();
        if (!$row) fail('Backup no longer available.');
        reply(['stamp'=>(int)$row['stamp'],'records'=>json_decode($row['payload'], true, 16, JSON_THROW_ON_ERROR)]);
    }
    $p->beginTransaction();
    $weekly = $p->query("SELECT payload FROM ace_business_backups WHERE id='weekly'".($mysql?' FOR UPDATE':''))->fetchColumn()==='on';
    if (in_array($action,['on','off'],true)) {
        $weekly = $action==='on';
        $p->prepare("UPDATE ace_business_backups SET payload=? WHERE id='weekly'")->execute([$action]);
    }
    $latest = (int)$p->query("SELECT MAX(stamp) FROM ace_business_backups WHERE id <> 'weekly'")->fetchColumn();
    $created = false;
    if ($action==='create'||($weekly && in_array($action,['on','due'],true) && time()-$latest>=604800)) {
        $records=[];
        foreach ($p->query('SELECT id,data FROM ace_business ORDER BY id') as $row) {
            $records[]=['id'=>$row['id'],'data'=>json_decode($row['data'],true,16,JSON_THROW_ON_ERROR)];
        }
        if (!$records && $action==='create') fail('Add a business before creating a backup.');
        if (count($records)>500) fail('Backups support up to 500 businesses.');
        if ($records) {
            $payload=json_encode($records,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
            $id=bin2hex(random_bytes(16));
            $p->prepare('INSERT INTO ace_business_backups (id,stamp,total,payload) VALUES (?,?,?,?)')
                ->execute([$id,time(),count($records),$payload]);
            $old=$p->prepare("SELECT id FROM ace_business_backups WHERE id <> 'weekly' AND id <> ? ORDER BY stamp DESC,id DESC");
            $old->execute([$id]);
            foreach(array_slice($old->fetchAll(PDO::FETCH_COLUMN),3) as $expired) {
                $p->prepare('DELETE FROM ace_business_backups WHERE id=?')->execute([$expired]);
            }
            $created=true;
        }
    }
    $list=$p->query("SELECT id,stamp,total FROM ace_business_backups WHERE id <> 'weekly' ORDER BY stamp DESC,id DESC")->fetchAll(PDO::FETCH_ASSOC);
    $p->commit();
    reply(compact('list','weekly','created'));
}
