@echo off
REM ============================================================
REM Woodesk Comercial — Agrupador de Migrações em Arquivo Único
REM ============================================================
cd /d "%~dp0..\supabase\migrations"
echo [Woodesk] Agrupando migracoes 001 a 050...
copy /b 001*.sql + 002*.sql + 003*.sql + 004*.sql + 005*.sql + 006*.sql + 007*.sql + 008*.sql + 009*.sql + 010*.sql + 011*.sql + 012*.sql + 013*.sql + 014*.sql + 015*.sql + 016*.sql + 017*.sql + 018*.sql + 019*.sql + 020*.sql + 021*.sql + 022*.sql + 023*.sql + 024*.sql + 025*.sql + 026*.sql + 027*.sql + 028*.sql + 029*.sql + 030*.sql + 031*.sql + 032*.sql + 033*.sql + 034*.sql + 035*.sql + 036*.sql + 037*.sql + 038*.sql + 039*.sql + 040*.sql + 041*.sql + 042*.sql + 043*.sql + 044*.sql + 045*.sql + 046*.sql + 047*.sql + 048*.sql + 049*.sql + 050*.sql 000_FULL_DATABASE_SETUP.sql
echo [Woodesk] Arquivo criado: supabase\migrations\000_FULL_DATABASE_SETUP.sql
pause
