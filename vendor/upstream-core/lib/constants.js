// Shared injection markers and required surfaces.

const ISOLATED_COPY_MARKER = '.antigravity-localization-isolated-copy';
const REQUIRED_2X_INJECTION_SURFACES = Object.freeze([
    'dist/main.js',
    'dist/preload.js',
    'dist/ipcHandlers.js',
    'dist/menu.js',
    'dist/tray.js',
    'dist/updater.js',
    'dist/loadingOverlay.js',
    'dist/ideInstall/wizardHtml.js',
]);

const SIGNATURE_START = "/* --- ANTIGRAVITY CHINESE LOCALIZATION START --- */";
const SIGNATURE_END = "/* --- ANTIGRAVITY CHINESE LOCALIZATION END --- */";

module.exports = {
    ISOLATED_COPY_MARKER,
    REQUIRED_2X_INJECTION_SURFACES,
    SIGNATURE_START,
    SIGNATURE_END
};
