@echo off
REM ============================================================
REM Woodesk Comercial — Migrador Automático de Banco de Dados
REM ============================================================
echo [Woodesk] Verificando dependencias...
cd /d "%~dp0.."
call npm install --save-dev pg @types/pg
echo [Woodesk] Executando migracoes no Supabase...
node scripts/migrate.mjs
pause
