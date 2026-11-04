# ============================================================
# Woodesk Comercial - Migrador Automatico de Banco de Dados (PowerShell)
# ============================================================
Write-Host "[Woodesk] Preparando ambiente de migracao..." -ForegroundColor Cyan
Set-Location -Path "$PSScriptRoot\.."

Write-Host "[Woodesk] Verificando dependencias e executando migracoes..." -ForegroundColor Green
node scripts/migrate.mjs

