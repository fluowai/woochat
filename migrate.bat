@echo off
cd /d "%~dp0wacrm-main"
call node scripts/migrate.mjs
