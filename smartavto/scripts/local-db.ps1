param([ValidateSet('start', 'stop', 'status')][string]$Action = 'start')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$local = Join-Path $root '.local-postgres'
$control = Join-Path $local 'node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe'
$data = Join-Path $local 'data'
if (!(Test-Path -LiteralPath $control) -or !(Test-Path -LiteralPath (Join-Path $data 'PG_VERSION'))) {
    throw 'Локальная база не подготовлена. Используйте PostgreSQL и укажите DATABASE_URL в .env.'
}

if ($Action -eq 'start') {
    $connection = [System.Net.Sockets.TcpClient]::new()
    try {
        $attempt = $connection.ConnectAsync('127.0.0.1', 55432)
        if ($attempt.Wait(1000) -and $connection.Connected) {
            Write-Output 'Порт локальной базы уже открыт'
            exit 0
        }
    } catch {
    } finally {
        $connection.Dispose()
    }
    & $control -D $data status *> $null
    if ($LASTEXITCODE -eq 0) { Write-Output 'Локальная база уже запущена'; exit 0 }
    & $control -D $data -l (Join-Path $local 'postgres.log') -o '-h 127.0.0.1 -p 55432' -w start
} else {
    & $control -D $data -w $Action
}
exit $LASTEXITCODE
