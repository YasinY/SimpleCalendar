const { mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const BROWSER_PROCESS_TYPE = 'browser';
const ELECTRON_MODULE = 'electron';
const WINDOW_MINIMIZE_CHANNEL = 'window:minimize';
const ACTIVATE_EVENT = 'activate';
const THEME_UPDATED_EVENT = 'updated';
const IS_PACKAGED_PROPERTY = 'isPackaged';
const EXECUTABLE_PATH_NAME = 'exe';
const INSTALL_DIR_PREFIX = 'simplecalendar-e2e-install-';
const EXECUTABLE_FILE_NAME = 'SimpleCalendar.exe';
const UNINSTALLER_FILE_NAME = 'Uninstall SimpleCalendar.exe';
const EMPTY_FILE = '';
const PORTABLE_BUILD_ENV_VARIABLE = 'SIMPLECALENDAR_E2E_PORTABLE_BUILD';
const ENABLED_FLAG = '1';
const RECORDED_CONSOLE_METHODS = ['info', 'error'];
const MESSAGE_PART_SEPARATOR = ' ';

function recordConsoleMessages() {
  globalThis.__e2eConsoleMessages = [];
  for (const methodName of RECORDED_CONSOLE_METHODS) {
    const original = console[methodName];
    console[methodName] = (...parts) => {
      globalThis.__e2eConsoleMessages.push(parts.map(String).join(MESSAGE_PART_SEPARATOR));
      original.apply(console, parts);
    };
  }
}

function createFakeInstallDirectory() {
  const installDir = mkdtempSync(path.join(tmpdir(), INSTALL_DIR_PREFIX));
  if (process.env[PORTABLE_BUILD_ENV_VARIABLE] === ENABLED_FLAG) return installDir;
  writeFileSync(path.join(installDir, UNINSTALLER_FILE_NAME), EMPTY_FILE);
  return installDir;
}

function simulateInstalledPackagedAppWithRecordedAutostart(app) {
  globalThis.__e2eLoginItemSettings = [];
  const executablePath = path.join(createFakeInstallDirectory(), EXECUTABLE_FILE_NAME);
  const originalGetPath = app.getPath.bind(app);
  Object.defineProperty(app, IS_PACKAGED_PROPERTY, { get: () => true, configurable: true });
  app.getPath = (name) => (name === EXECUTABLE_PATH_NAME ? executablePath : originalGetPath(name));
  app.setLoginItemSettings = (settings) => globalThis.__e2eLoginItemSettings.push(settings);
}

function exposeTrayAndEmitEventsBeforeWindowExists({ app, ipcMain, nativeTheme, Tray }) {
  const originalSetContextMenu = Tray.prototype.setContextMenu;
  Tray.prototype.setContextMenu = function setContextMenu(menu) {
    globalThis.__e2eTray = this;
    globalThis.__e2eTrayMenu = menu;
    app.emit(ACTIVATE_EVENT);
    ipcMain.emit(WINDOW_MINIMIZE_CHANNEL, {});
    nativeTheme.emit(THEME_UPDATED_EVENT);
    return originalSetContextMenu.call(this, menu);
  };
}

function installHooks() {
  const electron = require(ELECTRON_MODULE);
  simulateInstalledPackagedAppWithRecordedAutostart(electron.app);
  exposeTrayAndEmitEventsBeforeWindowExists(electron);
}

if (process.type === BROWSER_PROCESS_TYPE) {
  recordConsoleMessages();
  setImmediate(installHooks);
}
