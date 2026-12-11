[CmdletBinding()]
param(
    [string]$BackupDirectory = (Join-Path $env:LOCALAPPDATA 'TypeReady\Backups'),
    [string]$PostgresBin = 'C:\Program Files\PostgreSQL\19\bin'
)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$config = Get-Content -LiteralPath (Join-Path $project 'config\database.local.php') -Raw
$match = [regex]::Match($config, "'host'=>'(127\.0\.0\.1)','port'=>([0-9]+),'database'=>'([a-z_]+)','user'=>'([a-z_]+)','password'=>'([a-f0-9]{64})'")
if (-not $match.Success) { throw 'Run the TypeReady local database setup before making a backup.' }

$directory = [IO.Path]::GetFullPath($BackupDirectory)
$webRoot = [IO.Path]::GetFullPath((Split-Path -Parent $project)).TrimEnd('\') + '\'
if (($directory.TrimEnd('\') + '\').StartsWith($webRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Choose a backup directory outside the WAMP document root.'
}
[IO.Directory]::CreateDirectory($directory) | Out-Null
$directory = (Resolve-Path -LiteralPath $directory).ProviderPath
$stamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss')
$name = "typeready-${stamp}-$([guid]::NewGuid().ToString('N').Substring(0,8)).dump"
$archive = Join-Path $directory $name
$partial = "$archive.partial"
$previousPassword = [Environment]::GetEnvironmentVariable('PGPASSWORD', 'Process')

try {
    [Environment]::SetEnvironmentVariable('PGPASSWORD', $match.Groups[5].Value, 'Process')
    & (Join-Path $PostgresBin 'pg_dump.exe') --no-password --host $match.Groups[1].Value --port $match.Groups[2].Value --username $match.Groups[4].Value --format custom --file $partial $match.Groups[3].Value
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL backup failed.' }

    & (Join-Path $PostgresBin 'pg_restore.exe') --exit-on-error --file NUL $partial
    if ($LASTEXITCODE -ne 0) { throw 'The backup archive could not be read in full.' }
    Move-Item -LiteralPath $partial -Destination $archive
    Get-Item -LiteralPath $archive | Select-Object FullName, Length
} finally {
    [Environment]::SetEnvironmentVariable('PGPASSWORD', $previousPassword, 'Process')
    if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial }
}
