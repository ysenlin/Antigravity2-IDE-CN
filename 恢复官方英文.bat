@echo off
chcp 65001 >nul
setlocal
call :find_ide
if defined AG_IDE_AMBIGUOUS (
  echo [错误] 找到多个 Antigravity IDE 安装目录，请使用 patch_cli.js --install-dir 指定。
  pause
  exit /b 1
)
if not defined AG_IDE_EXE (
  echo [错误] 未找到 Antigravity IDE 安装目录。
  pause
  exit /b 1
)
set "ELECTRON_RUN_AS_NODE=1"
"%AG_IDE_EXE%" "%~dp0patch_cli.js" --revert --stop-running --install-dir "%AG_IDE_DIR%\resources\app"
set "AG_EXIT=%ERRORLEVEL%"
set "ELECTRON_RUN_AS_NODE="
if not "%AG_EXIT%"=="0" (
  pause
  exit /b %AG_EXIT%
)
echo.
echo [提示] 正在重新启动 Antigravity IDE...
start "" "%AG_IDE_EXE%"
exit /b 0

:find_ide
set "AG_IDE_COUNT=0"
for %%I in (
  "%LOCALAPPDATA%\Programs\Antigravity IDE\Antigravity IDE.exe"
  "%LOCALAPPDATA%\Programs\Antigravity\Antigravity IDE.exe"
  "%ProgramFiles%\Antigravity IDE\Antigravity IDE.exe"
  "%ProgramFiles%\Antigravity\Antigravity IDE.exe"
  "%ProgramFiles(x86)%\Antigravity IDE\Antigravity IDE.exe"
) do if exist "%%~I" (
  set /a AG_IDE_COUNT+=1
  if not defined AG_IDE_EXE set "AG_IDE_EXE=%%~I"
  if not defined AG_IDE_DIR set "AG_IDE_DIR=%%~dpI"
)
if %AG_IDE_COUNT% GTR 1 set "AG_IDE_AMBIGUOUS=1"
exit /b 0
