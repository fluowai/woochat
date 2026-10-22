# ==============================================================================
# WooCRM Flows — Automated White-label Image Builder (PowerShell)
# ==============================================================================
$ErrorActionPreference = "Stop"

$RepoUrl = "https://github.com/baptisteArno/typebot.io.git"
$TargetTag = "v2.30.0"
$WorkDir = "./temp-typebot-src"
$RegistryBuilder = "ghcr.io/fluowai/woocrm-flows-builder:latest"
$RegistryViewer = "ghcr.io/fluowai/woocrm-flows-viewer:latest"

Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host " WooCRM Flows — Compilação de Imagens 100% White-label" -ForegroundColor Cyan
Write-Host "====================================================================" -ForegroundColor Cyan

# 1. Clonar repositório base se não existir
if (-Not (Test-Path $WorkDir)) {
    Write-Host "[1/4] Clonando Typebot ($TargetTag)..." -ForegroundColor Yellow
    git clone --depth 1 --branch $TargetTag $RepoUrl $WorkDir
} else {
    Write-Host "[1/4] Diretório $WorkDir já existe, prosseguindo..." -ForegroundColor Yellow
}

# 2. Executar script de higienização de marca
Write-Host "[2/4] Executando substituição de marca e desativação de telemetria..." -ForegroundColor Yellow
node ./rebrand.js $WorkDir

# 3. Compilar Docker Builder
Write-Host "[3/4] Compilando Dockerfile do Builder..." -ForegroundColor Yellow
docker build -f "$WorkDir/apps/builder/Dockerfile" -t $RegistryBuilder $WorkDir

# 4. Compilar Docker Viewer
Write-Host "[4/4] Compilando Dockerfile do Viewer..." -ForegroundColor Yellow
docker build -f "$WorkDir/apps/viewer/Dockerfile" -t $RegistryViewer $WorkDir

Write-Host "====================================================================" -ForegroundColor Green
Write-Host " Sucesso! Imagens compiladas:" -ForegroundColor Green
Write-Host " - $RegistryBuilder" -ForegroundColor Green
Write-Host " - $RegistryViewer" -ForegroundColor Green
Write-Host "====================================================================" -ForegroundColor Green
Write-Host "Para publicar no registro privado, execute:"
Write-Host "  docker push $RegistryBuilder"
Write-Host "  docker push $RegistryViewer"
