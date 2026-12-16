@echo off
setlocal EnableExtensions

set "PRODUCTION_DIR=%~dp0..\production"
set "BACKUP_DIR=%PRODUCTION_DIR%\backups"

cd /d "%PRODUCTION_DIR%" || exit /b 1

if not exist ".env" (
    echo ERROR: Production .env file is missing.
    exit /b 1
)

if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"

for /f %%I in ('python -c "from datetime import datetime; print(datetime.now().strftime('%%Y%%m%%d_%%H%%M%%S'))"') do set "TIMESTAMP=%%I"

if not defined TIMESTAMP (
    echo ERROR: Unable to generate backup timestamp.
    exit /b 1
)

set "BACKUP_FILE=%BACKUP_DIR%\worksphere_%TIMESTAMP%.dump"

echo ==========================================
echo WorkSphere PostgreSQL Backup
echo ==========================================

docker compose exec -T postgres sh -c "pg_dump -U $POSTGRES_USER -d $POSTGRES_DB -Fc" > "%BACKUP_FILE%.partial"

if errorlevel 1 (
    echo ERROR: Database backup failed.
    del "%BACKUP_FILE%.partial"
    exit /b 1
)

for %%F in ("%BACKUP_FILE%.partial") do (
    if %%~zF EQU 0 (
        echo ERROR: Backup file is empty.
        del "%BACKUP_FILE%.partial"
        exit /b 1
    )
)

docker compose exec -T postgres pg_restore --list < "%BACKUP_FILE%.partial" > nul

if errorlevel 1 (
    echo ERROR: Backup archive validation failed.
    exit /b 1
)

move "%BACKUP_FILE%.partial" "%BACKUP_FILE%" > nul

if errorlevel 1 exit /b 1

echo.
echo Backup completed successfully.
echo File: %BACKUP_FILE%

certutil -hashfile "%BACKUP_FILE%" SHA256

endlocal
exit /b 0