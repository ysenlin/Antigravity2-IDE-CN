#!/bin/bash
set -u

AG_SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd -P)" || exit 1
AG_APP=""
AG_EXE=""
AG_COUNT=0

for AG_CANDIDATE in \
    "/Applications/Antigravity IDE.app" \
    "/Applications/Antigravity.app" \
    "$HOME/Applications/Antigravity IDE.app" \
    "$HOME/Applications/Antigravity.app"
do
    AG_NAME="$(/usr/bin/plutil -extract CFBundleExecutable raw -o - "$AG_CANDIDATE/Contents/Info.plist" 2>/dev/null)" || continue
    case "$AG_NAME" in
        ""|"."|".."|*/*) continue ;;
    esac
    AG_CANDIDATE_EXE="$AG_CANDIDATE/Contents/MacOS/$AG_NAME"
    if [ -f "$AG_CANDIDATE/Contents/Resources/app/product.json" ] && [ -f "$AG_CANDIDATE_EXE" ]; then
        AG_COUNT=$((AG_COUNT + 1))
        AG_APP="$AG_CANDIDATE"
        AG_EXE="$AG_CANDIDATE_EXE"
    fi
done

if [ "$AG_COUNT" -gt 1 ]; then
    echo "[ERROR] 找到多个 Antigravity IDE，请直接运行 patch_cli.js 并用 --install-dir 指定目标。"
    [ -t 0 ] && read -r -p "按回车键关闭..."
    exit 1
fi
if [ "$AG_COUNT" -eq 0 ]; then
    echo "[ERROR] 未在 /Applications 或 ~/Applications 找到 Antigravity IDE。"
    [ -t 0 ] && read -r -p "按回车键关闭..."
    exit 1
fi

ELECTRON_RUN_AS_NODE=1 "$AG_EXE" "$AG_SCRIPT_DIR/patch_cli.js" \
    --stop-running --install-dir "$AG_APP/Contents/Resources/app"
AG_EXIT=$?
unset ELECTRON_RUN_AS_NODE

if [ "$AG_EXIT" -ne 0 ]; then
    [ -t 0 ] && read -r -p "按回车键关闭..."
    exit "$AG_EXIT"
fi

if ! /usr/bin/xattr -dr com.apple.quarantine "$AG_APP" 2>/dev/null || \
   ! node "$AG_SCRIPT_DIR/scripts/resign_macos_app.js" "$AG_APP" || \
   ! /usr/bin/codesign --force --deep --sign - --timestamp=none "$AG_APP"; then
    echo "[ERROR] macOS 应用重签名失败，正在恢复本次补丁。"
    ELECTRON_RUN_AS_NODE=1 "$AG_EXE" "$AG_SCRIPT_DIR/patch_cli.js" --revert \
        --install-dir "$AG_APP/Contents/Resources/app"
    AG_REVERT_EXIT=$?
    unset ELECTRON_RUN_AS_NODE
    /usr/bin/codesign --force --deep --sign - --timestamp=none "$AG_APP" >/dev/null 2>&1 || true
    if [ "$AG_REVERT_EXIT" -ne 0 ]; then
        echo "[ERROR] 自动恢复也失败，请保留终端输出并不要启动 IDE。"
    fi
    [ -t 0 ] && read -r -p "按回车键关闭..."
    exit 1
fi

open "$AG_APP"
exit $?
