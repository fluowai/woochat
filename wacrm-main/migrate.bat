@echo off
cd /d "%~dp0"
call node scripts/migrate.mjs
