import { app, BrowserWindow, ipcMain, nativeTheme, Notification, type IpcMainInvokeEvent } from 'electron';
import {
  APP_LOCALE,
  APP_USER_MODEL_ID,
  DEVELOPMENT_APP_USER_MODEL_ID,
  EXECUTABLE_PATH_NAME,
  HIDDEN_LAUNCH_FLAG,
  NOTIFICATION_BODY_SEPARATOR,
  NOTIFICATION_BODY_SUFFIX,
  NOTIFICATION_DATE_FORMAT,
  PRELOAD_PATH,
  RENDERER_ENTRY_PATH,
  THEME_BACKGROUNDS,
  USER_DATA_PATH_NAME,
  WINDOW_OPTIONS
} from './constants';
import { isInstalledBuild } from './installedBuild';
import { DATE_RANGE_SCHEMA, EVENT_ID_SCHEMA, OCCURRENCE_REF_SCHEMA, parseEventInput } from './ipc/ipcSchemas';
import { createMcpAccess } from './mcp/createMcpAccess';
import { resolveMcpPort } from './mcp/mcpPort';
import { ReminderScheduler } from './reminders/ReminderScheduler';
import { openStorage } from './storage/openStorage';
import { lockNavigation } from './windowSecurity';
import { IPC_CHANNELS } from '@shared/ipcChannels';
import type { McpAccess } from './mcp/McpAccess';
import type { CalendarStorage } from './storage/calendarStorage';
import type { TrayManager } from './tray/TrayManager';
import type { StartupSequence } from './startup/StartupSequence';
import type { CalendarEvent } from '@shared/calendarEvent';
import type { Theme } from '@shared/theme';

const DID_FINISH_LOAD_EVENT = 'did-finish-load';
const UNTRUSTED_SENDER_MESSAGE = 'ipc request from an untrusted sender';

type IpcSender = Pick<IpcMainInvokeEvent, 'sender'>;

const WINDOW_CONTROL_ACTIONS: Record<string, (window: BrowserWindow) => void> = {
  [IPC_CHANNELS.WINDOW_MINIMIZE]: (window) => window.minimize(),
  [IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE]: (window) => (window.isMaximized() ? window.unmaximize() : window.maximize()),
  [IPC_CHANNELS.WINDOW_HIDE]: (window) => window.hide()
};

export class MainApplication {
  readonly #trayManager: TrayManager;
  readonly #startup: StartupSequence;
  readonly #dateFormatter = new Intl.DateTimeFormat(APP_LOCALE, NOTIFICATION_DATE_FORMAT);
  #storage: CalendarStorage | null = null;
  #scheduler: ReminderScheduler | null = null;
  #mcp: McpAccess | null = null;
  #mainWindow: BrowserWindow | null = null;
  #isQuitting = false;

  constructor(trayManager: TrayManager, startup: StartupSequence) {
    this.#trayManager = trayManager;
    this.#startup = startup;
  }

  run(): void {
    if (!app.requestSingleInstanceLock()) {
      app.quit();
      return;
    }
    app.on('second-instance', () => this.#revealWindow());
    app.on('before-quit', () => this.#markQuitting());
    app.on('will-quit', () => this.#shutDown());
    app.on('window-all-closed', () => {});
    app.on('activate', () => this.#revealWindow());
    void app.whenReady().then(() => this.#bootstrap());
  }

  #bootstrap(): void {
    app.setAppUserModelId(app.isPackaged ? APP_USER_MODEL_ID : DEVELOPMENT_APP_USER_MODEL_ID);
    this.#registerAutostart();

    const userDataPath = app.getPath(USER_DATA_PATH_NAME);
    const storage = openStorage(userDataPath);
    this.#storage = storage;
    this.#scheduler = new ReminderScheduler(storage.events, (event, eventDate) => this.#showNotification(event, eventDate));

    const settings = storage.settings.getAll();
    this.#applyTheme(settings.theme);
    nativeTheme.on('updated', () => this.#mainWindow?.setBackgroundColor(this.#currentBackgroundColor()));

    const mcp = createMcpAccess({
      events: storage.events,
      userDataPath,
      version: app.getVersion(),
      port: resolveMcpPort(process.env),
      onEventsChanged: () => this.#mainWindow?.webContents.send(IPC_CHANNELS.EVENTS_CHANGED)
    });
    this.#mcp = mcp;
    void mcp.apply(settings.mcpEnabled);

    this.#registerIpcHandlers(storage, mcp);
    this.#trayManager.create({ onOpen: () => this.#revealWindow(), onQuit: () => this.#quit() });

    this.#scheduler.start();
    void this.#startup.run({
      autoUpdate: settings.autoUpdate,
      backgroundColor: this.#currentBackgroundColor(),
      openMainWindow: () => this.#openMainWindow(),
      onFinished: () => this.#revealAfterStartup()
    });
  }

  #openMainWindow(): Promise<void> {
    const window = this.#createWindow();
    this.#mainWindow = window;
    return new Promise((resolve) => window.webContents.once(DID_FINISH_LOAD_EVENT, () => resolve()));
  }

  #revealAfterStartup(): void {
    if (this.#startsHidden()) return;
    this.#revealWindow();
  }

  #startsHidden(): boolean {
    if (process.argv.includes(HIDDEN_LAUNCH_FLAG)) return true;
    return app.getLoginItemSettings().wasOpenedAtLogin;
  }

  #showNotification(event: CalendarEvent, eventDate: Date): void {
    const body = this.#dateFormatter.format(eventDate) + NOTIFICATION_BODY_SEPARATOR + event.time + NOTIFICATION_BODY_SUFFIX;
    new Notification({ title: event.title, body }).show();
  }

  #currentBackgroundColor(): string {
    return nativeTheme.shouldUseDarkColors ? THEME_BACKGROUNDS.dark : THEME_BACKGROUNDS.light;
  }

  #applyTheme(theme: Theme): void {
    nativeTheme.themeSource = theme;
    this.#mainWindow?.setBackgroundColor(this.#currentBackgroundColor());
  }

  #createWindow(): BrowserWindow {
    const window = new BrowserWindow({
      ...WINDOW_OPTIONS,
      backgroundColor: this.#currentBackgroundColor(),
      webPreferences: {
        preload: PRELOAD_PATH,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    window.removeMenu();
    const webContents = window.webContents;
    lockNavigation(webContents);
    webContents.on('did-fail-load', (_event, code, description) => console.error('renderer load failed', code, description));
    webContents.on('render-process-gone', (_event, details) => console.error('renderer gone', details));
    void window.loadFile(RENDERER_ENTRY_PATH);
    window.on('close', (nativeEvent) => {
      if (this.#isQuitting) return;
      nativeEvent.preventDefault();
      window.hide();
    });
    return window;
  }

  #revealWindow(): void {
    const window = this.#mainWindow;
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }

  #markQuitting(): void {
    this.#isQuitting = true;
  }

  #shutDown(): void {
    void this.#mcp?.apply(false);
    this.#storage?.database.$client.close();
  }

  #quit(): void {
    this.#markQuitting();
    this.#scheduler?.stop();
    this.#trayManager.destroy();
    app.quit();
  }

  #registerAutostart(): void {
    if (!app.isPackaged) return;
    if (!isInstalledBuild(app.getPath(EXECUTABLE_PATH_NAME))) return;
    app.setLoginItemSettings({
      openAtLogin: true,
      args: [HIDDEN_LAUNCH_FLAG]
    });
  }

  #registerWindowControlHandlers(): void {
    for (const [channel, action] of Object.entries(WINDOW_CONTROL_ACTIONS)) {
      ipcMain.on(channel, (request) => {
        const window = this.#mainWindow;
        if (!window || !this.#isFromMainWindow(request)) return;
        action(window);
      });
    }
  }

  #isFromMainWindow({ sender }: IpcSender): boolean {
    return sender === this.#mainWindow?.webContents;
  }

  #handleFromMainWindow(channel: string, handler: (payload: unknown) => unknown): void {
    ipcMain.handle(channel, (request, payload: unknown) => {
      if (!this.#isFromMainWindow(request)) throw new Error(UNTRUSTED_SENDER_MESSAGE);
      return handler(payload);
    });
  }

  #registerIpcHandlers({ events, settings }: CalendarStorage, mcp: McpAccess): void {
    this.#handleFromMainWindow(IPC_CHANNELS.GET_EVENTS, (range) => events.getBetween(DATE_RANGE_SCHEMA.parse(range)));
    this.#handleFromMainWindow(IPC_CHANNELS.SAVE_EVENT, (input) => events.save(parseEventInput(input)));
    this.#handleFromMainWindow(IPC_CHANNELS.SAVE_OCCURRENCE, (input) => events.saveOccurrence(parseEventInput(input)));
    this.#handleFromMainWindow(IPC_CHANNELS.DELETE_EVENT, (id) => events.delete(EVENT_ID_SCHEMA.parse(id)));
    this.#handleFromMainWindow(IPC_CHANNELS.DELETE_OCCURRENCE, (ref) => events.deleteOccurrence(OCCURRENCE_REF_SCHEMA.parse(ref)));
    this.#handleFromMainWindow(IPC_CHANNELS.GET_SETTINGS, () => settings.getAll());
    this.#handleFromMainWindow(IPC_CHANNELS.GET_MCP_STATUS, () => mcp.status());
    this.#handleFromMainWindow(IPC_CHANNELS.UPDATE_SETTINGS, async (patch) => {
      const updated = settings.update(patch);
      this.#applyTheme(updated.theme);
      await mcp.apply(updated.mcpEnabled);
      return updated;
    });
    ipcMain.handle(IPC_CHANNELS.GET_APP_VERSION, () => app.getVersion());
    this.#registerWindowControlHandlers();
  }
}
