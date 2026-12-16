@echo off
setlocal EnableExtensions

set "PRODUCTION_DIR=%~dp0..\production"

if "%~1"=="" (
    echo Usage: restore-postgres.cmd path-to-backup.dump
    exit /b 1
)

set "BACKUP_FILE=%~f1"

if not exist "%BACKUP_FILE%" (
    echo ERROR: Backup file not found.
    exit /b 1
)

cd /d "%PRODUCTION_DIR%" || exit /b 1

if not exist ".env" (
    echo ERROR: Production .env file is missing.
    exit /b 1
)

echo ==========================================
echo WorkSphere PostgreSQL Recovery
echo ==========================================
echo Backup: %BACKUP_FILE%
echo.
echo Recovery will use a separate database.
echo The existing production database will not be replaced.
echo.

docker compose exec -T postgres pg_restore --list < "%BACKUP_FILE%" > nul

if errorlevel 1 (
    echo ERROR: Invalid backup archive.
    exit /b 1
)

for /f %%I in ('python -c "from datetime import datetime; print(datetime.now().strftime('%%Y%%m%%d_%%H%%M%%S'))"') do set "TIMESTAMP=%%I"

if not defined TIMESTAMP exit /b 1

set "RECOVERY_DB=worksphere_recovery_%TIMESTAMP%"

set /p "CONFIRM=Type RESTORE to continue: "

if /i not "%CONFIRM%"=="RESTORE" (
    echo Recovery cancelled.
    exit /b 1
)

docker compose exec -T postgres sh -c "createdb -U $POSTGRES_USER %RECOVERY_DB%"

if errorlevel 1 (
    echo ERROR: Recovery database creation failed.
    exit /b 1
)

docker compose exec -T postgres sh -c "pg_restore -U $POSTGRES_USER -d %RECOVERY_DB% --no-owner --no-privileges --exit-on-error --single-transaction" < "%BACKUP_FILE%"

if errorlevel 1 (
    echo ERROR: Database restoration failed.
    echo Inspect the recovery database before retrying.
    exit /b 1
)

docker compose exec -T postgres sh -c "psql -U $POSTGRES_USER -d %RECOVERY_DB% -c 'SELECT COUNT(*) FROM information_schema.tables;'"

if errorlevel 1 (
    echo ERROR: Recovery database verification failed.
    exit /b 1
)

echo.
echo Recovery completed.
echo Recovery database: %RECOVERY_DB%
echo Existing production database remains unchanged.
echo Application-level data verification is required.

endlocal
exit /b 0