$ErrorActionPreference = 'Stop'
$psql = 'C:\Program Files\PostgreSQL\19\bin\psql.exe'
Set-Location -LiteralPath $PSScriptRoot
if (Test-Path 'config/database.local.php') { throw 'Local database configuration already exists. Setup stopped to avoid overwriting credentials.' }
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
$password = -join ($bytes | ForEach-Object { $_.ToString('x2') })
$sql = @"
\set ON_ERROR_STOP on
CREATE ROLE typeready_app LOGIN PASSWORD '$password';
CREATE DATABASE typeready OWNER typeready_app;
"@
Write-Host 'Enter the PostgreSQL postgres password when prompted.'
$sql | & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W
if ($LASTEXITCODE -ne 0) { throw 'Database creation failed. No credentials were saved.' }
@"
<?php
return ['host'=>'127.0.0.1','port'=>5432,'database'=>'typeready','user'=>'typeready_app','password'=>'$password'];
"@ | Set-Content 'config/database.local.php' -Encoding ascii
try {
    $env:PGPASSWORD = $password
    $schemaFiles = @('database/schema.sql') + @(Get-ChildItem -LiteralPath 'database' -Filter '0*.sql' -File |
        Sort-Object Name | Select-Object -ExpandProperty FullName)
    foreach ($schemaFile in $schemaFiles) {
        & $psql -h 127.0.0.1 -p 5432 -U typeready_app -d typeready -w -v ON_ERROR_STOP=1 -f $schemaFile
        if ($LASTEXITCODE -ne 0) { throw "Schema installation failed at $schemaFile." }
    }
    & $psql -h 127.0.0.1 -p 5432 -U typeready_app -d typeready -w -c 'SELECT current_database(), current_user;'
    if ($LASTEXITCODE -ne 0) { throw 'Connection verification failed.' }
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
Write-Host 'TypeReady database setup complete.' -ForegroundColor Green
