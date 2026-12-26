$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    & (Join-Path $PSScriptRoot 'local-db.ps1') start
    if ($LASTEXITCODE -ne 0) { throw 'Не удалось запустить PostgreSQL' }
    & node scripts/ensure-local-db.js
    if ($LASTEXITCODE -ne 0) { throw 'Не удалось подготовить базу' }
    & npm.cmd run db:migrate
    if ($LASTEXITCODE -ne 0) { throw 'Миграции завершились с ошибкой' }
    & npm.cmd run db:seed
    if ($LASTEXITCODE -ne 0) { throw 'Загрузка каталога завершилась с ошибкой' }
    & npm.cmd run dev
} finally {
    Pop-Location
}
