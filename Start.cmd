@echo off
setlocal
cd /d "%~dp0"
set "ACE_MYSQL_DSN="
set "ACE_DB=%LOCALAPPDATA%\AceWebPro"
if not exist "%ACE_DB%" mkdir "%ACE_DB%"
set "PHPBIN="
for %%F in (php.exe) do set "PHPBIN=%%~$PATH:F"
if exist "C:\xampp\php\php.exe" set "PHPBIN=C:\xampp\php\php.exe"
if exist "%~dp0runtime\php.exe" set "PHPBIN=%~dp0runtime\php.exe"
if not defined PHPBIN (
 echo PHP missing. Install PHP 8.2+ with PDO SQLite or extract Windows PHP into the runtime folder beside Start.cmd.
 echo You can use Preview.html without PHP.
 pause
 exit /b 1
)
set "FLAGS="
"%PHPBIN%" -r "exit(extension_loaded('pdo_sqlite')?0:1);"
if errorlevel 1 set "FLAGS=-d extension=pdo_sqlite"
for %%F in ("%PHPBIN%") do pushd "%%~dpF"
"%PHPBIN%" %FLAGS% -r "exit(extension_loaded('pdo_sqlite')?0:1);"
if errorlevel 1 (
 echo Enable pdo_sqlite in php.ini and check extension_dir.
 pause
 exit /b 1
)
"%PHPBIN%" %FLAGS% "%~dp0public\index.php" setup
if errorlevel 1 (
 echo Setup failed. Check PHP version and database permissions.
 pause
 exit /b 1
)
"%PHPBIN%" -r "exit(extension_loaded('curl')?0:1);"
if errorlevel 1 set "FLAGS=%FLAGS% -d extension=curl"
set "ACE_PUBLIC=%~dp0public"
echo Open http://127.0.0.1:8765 and keep this window open.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $f=Join-Path $env:ACE_DB 'hostinger.dpapi'; if(Test-Path -LiteralPath $f){$sec=ConvertTo-SecureString ([IO.File]::ReadAllText($f)); $env:ACE_HOSTINGER_TOKEN=([System.Net.NetworkCredential]::new('',$sec)).Password}; $opts=@($env:FLAGS.Split(' ') | Where-Object {$_}); & $env:PHPBIN @opts -S 127.0.0.1:8765 -t $env:ACE_PUBLIC"
popd
pause
