# Woodesk Automation Engine - Startup Script (PowerShell)
Write-Host "Iniciando Woodesk Automation Engine..." -ForegroundColor Cyan

$composeFile = Join-Path $PSScriptRoot "..\docker-compose.engine.yml"

if (Test-Path $composeFile) {
    docker compose -f $composeFile up -d --build
    Write-Host "Woodesk Automation Engine iniciado com sucesso!" -ForegroundColor Green
    Write-Host "Builder UI: http://localhost:3123" -ForegroundColor Yellow
    Write-Host "Realtime WebSocket: ws://localhost:1999" -ForegroundColor Yellow
} else {
    Write-Host "Arquivo docker-compose.engine.yml não encontrado em $composeFile" -ForegroundColor Red
}
