# Creates a dedicated 'vitae' Postgres login + database WITHOUT needing the
# forgotten 'postgres' password. It briefly allows passwordless localhost
# access, creates the login, then ALWAYS restores your original auth config
# (even if an error happens). Your existing 'postgres' password is NOT changed.
$ErrorActionPreference = 'Stop'
$data  = "E:\Program Files\PostgreSQL\data"
$hba   = Join-Path $data 'pg_hba.conf'
$bak   = Join-Path $data 'pg_hba.conf.vitae-bak'
$pgctl = 'E:\Program Files\PostgreSQL\bin\pg_ctl.exe'
$psql  = 'E:\Program Files\PostgreSQL\bin\psql.exe'
$pw    = 'vitae_dev_2026'

Write-Host "1/5 Backing up pg_hba.conf..." -ForegroundColor Cyan
Copy-Item $hba $bak -Force

try {
    Write-Host "2/5 Temporarily allowing passwordless localhost access..." -ForegroundColor Cyan
    (Get-Content $hba) | ForEach-Object {
        if     ($_ -match '^\s*host\s+all\s+all\s+127\.0\.0\.1/32') { 'host    all             all             127.0.0.1/32            trust' }
        elseif ($_ -match '^\s*host\s+all\s+all\s+::1/128')         { 'host    all             all             ::1/128                 trust' }
        else { $_ }
    } | Set-Content $hba -Encoding ascii

    & $pgctl reload -D $data | Out-Null
    Start-Sleep -Seconds 2

    Write-Host "3/5 Creating 'vitae' login and database..." -ForegroundColor Cyan
    $roleExists = (& $psql -U postgres -h 127.0.0.1 -w -d postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='vitae'")
    if ($roleExists -ne '1') {
        & $psql -U postgres -h 127.0.0.1 -w -d postgres -c "CREATE ROLE vitae LOGIN PASSWORD '$pw';"
    } else {
        & $psql -U postgres -h 127.0.0.1 -w -d postgres -c "ALTER ROLE vitae LOGIN PASSWORD '$pw';"
    }
    $dbExists = (& $psql -U postgres -h 127.0.0.1 -w -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='vitae'")
    if ($dbExists -ne '1') {
        & $psql -U postgres -h 127.0.0.1 -w -d postgres -c "CREATE DATABASE vitae OWNER vitae;"
    }
}
finally {
    Write-Host "4/5 Restoring your original auth config..." -ForegroundColor Cyan
    Copy-Item $bak $hba -Force
    & $pgctl reload -D $data | Out-Null
    Start-Sleep -Seconds 2
}

Write-Host "5/5 Verifying the new 'vitae' login..." -ForegroundColor Cyan
$env:PGPASSWORD = $pw
$check = (& $psql -U vitae -h 127.0.0.1 -w -d vitae -tAc "SELECT 'OK:'||current_user||'@'||current_database()")
$env:PGPASSWORD = ''

Write-Host ""
if ($check -like 'OK:vitae@vitae*') {
    Write-Host "SUCCESS - Vitae database is ready." -ForegroundColor Green
    Write-Host "DATABASE_URL = postgres://vitae:$pw@localhost:5432/vitae"
} else {
    Write-Host "Did not verify. Output: $check" -ForegroundColor Red
    Write-Host "Your original auth config has been restored. Tell Claude what you see."
}
