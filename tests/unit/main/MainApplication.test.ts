import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APP_USER_MODEL_ID,
  DEVELOPMENT_APP_USER_MODEL_ID,
  EXECUTABLE_PATH_NAME,
  HIDDEN_LAUNCH_FLAG,
  RENDERER_ENTRY_PATH,
  THEME_BACKGROUNDS
} from '@main/constants';
import { isInstalledBuild } from '@main/installedBuild';
import { createMcpAccess } from '@main/mcp/createMcpAccess';
import { MCP_DEFAULT_PORT } from '@main/mcp/mcpConstants';
import { MainApplication } from '@main/MainApplication';
import { openStorage } from '@main/storage/openStorage';
import { IPC_CHANNELS } from '@shared/ipcChannels';
import { DEFAULT_SETTINGS } from '@shared/settingsDefaults';
import type { McpAccess } from '@main/mcp/McpAccess';
import type { McpAccessContext } from '@main/mcp/mcpAccessContext';
import type { CalendarStorage } from '@main/storage/calendarStorage';
import type { TrayManager } from '@main/tray/TrayManager';
import type { StartupSequence } from '@main/startup/StartupSequence';
import type { StartupOptions } from '@main/startup/startupOptions';
import type { McpStatus } from '@shared/mcpStatus';
import type { Settings } from '@shared/settings';
import { createCalendarEvent } from '@tests/support/calendarEventFactory';
import {
  FAKE_APP_VERSION,
  FakeBrowserWindow,
  FakeNotification,
  appListeners,
  fakeApp,
  fakeNativeTheme,
  invokeListener,
  ipcHandlers,
  ipcListeners,
  resetElectronMock,
  resolveAppReady,
  themeListeners,
  webContentsListeners,
  windowListeners
} from '@tests/support/electronMock';

vi.mock('electron', async () => (await import('@tests/support/electronMock')).electronMock);
vi.mock('@main/storage/openStorage', () => ({ openStorage: vi.fn() }));
vi.mock('@main/installedBuild', () => ({ isInstalledBuild: vi.fn() }));
vi.mock('@main/mcp/createMcpAccess', () => ({ createMcpAccess: vi.fn() }));

const USER_DATA_PATH = 'C:/user-data';
const USER_DATA_PATH_NAME = 'userData';
const SECOND_INSTANCE = 'second-instance';
const BEFORE_QUIT = 'before-quit';
const WILL_QUIT = 'will-quit';
const WINDOW_ALL_CLOSED = 'window-all-closed';
const ACTIVATE = 'activate';
const APP_EVENTS = [SECOND_INSTANCE, BEFORE_QUIT, WILL_QUIT, WINDOW_ALL_CLOSED, ACTIVATE];
const NO_TIMERS = 0;
const NO_WINDOWS = 0;
const SINGLE_NOTIFICATION = 1;
const DID_FINISH_LOAD = 'did-finish-load';
const DID_FAIL_LOAD = 'did-fail-load';
const RENDER_PROCESS_GONE = 'render-process-gone';
const CLOSE_EVENT = 'close';
const THEME_UPDATED = 'updated';
const LOAD_ERROR_CODE = -3;
const LOAD_ERROR_DESCRIPTION = 'ERR_ABORTED';
const GONE_DETAILS = { reason: 'crashed' };
const DATE_RANGE = { from: '2026-09-01', to: '2026-09-30' };
const MALFORMED_DATE_RANGE = { from: '2026-09-01', to: 'zzz' };
const EVENT_ID = 'event-42';
const TODAY = '2026-09-16';
const EVENT_INPUT = { title: 'Meeting', date: TODAY, time: '09:00' };
const OCCURRENCE_INPUT = { ...EVENT_INPUT, id: EVENT_ID, occurrenceDate: TODAY, title: 'Ausnahme' };
const MALFORMED_DATE_INPUT = { ...EVENT_INPUT, date: 'NaN-NaN-NaN' };
const UNTRUSTED_SENDER_MESSAGE = 'ipc request from an untrusted sender';
const WILL_NAVIGATE = 'will-navigate';
const FOREIGN_URL = 'https://example.com/';
const OCCURRENCE_REF = { id: EVENT_ID, occurrenceDate: TODAY };
const NOW = new Date(2026, 8, 16, 9, 0, 0, 0);
const DARK_THEME_PATCH: Partial<Settings> = { theme: 'dark' };
const MCP_ENABLED_PATCH: Partial<Settings> = { mcpEnabled: true };
const MCP_STATUS: McpStatus = { state: 'running', url: 'http://127.0.0.1:47821/mcp', token: 'token' };
const DUE_EVENT = createCalendarEvent({ date: TODAY, time: '09:00', reminderMinutes: 0, notified: false });
const DUE_EVENT_BODY = '16.09.2026 um 09:00 Uhr';
const FIRST_INDEX = 0;
const STARTUP_NOT_RUN = 'startup was not run';

type StorageStub = ReturnType<typeof createStorageStub>;

function createStorageStub() {
  return {
    database: { $client: { close: vi.fn() } },
    events: {
      getBetween: vi.fn(() => []),
      save: vi.fn((input: unknown) => input),
      saveOccurrence: vi.fn((input: unknown) => input),
      delete: vi.fn(),
      deleteOccurrence: vi.fn(() => true),
      getPendingReminders: vi.fn((_referenceDate: string) => [DUE_EVENT]),
      markNotified: vi.fn()
    },
    settings: {
      getAll: vi.fn((): Settings => DEFAULT_SETTINGS),
      update: vi.fn((patch: Partial<Settings>) => ({ ...DEFAULT_SETTINGS, ...patch }))
    }
  };
}

function createMcpStub() {
  return {
    apply: vi.fn((_enabled: boolean) => Promise.resolve()),
    status: vi.fn(() => MCP_STATUS)
  };
}

function mcpContext(): McpAccessContext {
  return vi.mocked(createMcpAccess).mock.calls[FIRST_INDEX][FIRST_INDEX];
}

function createTrayStub() {
  const handlers = { onOpen: () => {}, onQuit: () => {} };
  return {
    handlers,
    create: vi.fn((created: typeof handlers) => Object.assign(handlers, created)),
    destroy: vi.fn()
  };
}

function createStartupStub() {
  let captured: StartupOptions | undefined;
  let loaded: Promise<void> | undefined;
  return {
    run: vi.fn((options: StartupOptions) => {
      captured = options;
      loaded = options.openMainWindow();
      return loaded;
    }),
    options: (): StartupOptions => {
      if (!captured) throw new Error(STARTUP_NOT_RUN);
      return captured;
    },
    loaded: (): Promise<void> => {
      if (!loaded) throw new Error(STARTUP_NOT_RUN);
      return loaded;
    }
  };
}

function flushPromises(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function mainWindow(): FakeBrowserWindow {
  return FakeBrowserWindow.instances[FIRST_INDEX];
}

function fromMainWindow(): { sender: FakeBrowserWindow['webContents'] } {
  return { sender: mainWindow().webContents };
}

function fromForeignSender(): { sender: object } {
  return { sender: {} };
}

const originalArgv = process.argv;
let storage: StorageStub;
let mcp: ReturnType<typeof createMcpStub>;
let tray: ReturnType<typeof createTrayStub>;
let startup: ReturnType<typeof createStartupStub>;
let application: MainApplication;

async function startApplication(): Promise<void> {
  application.run();
  resolveAppReady();
  await flushPromises();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(NOW);
  vi.clearAllMocks();
  resetElectronMock();
  fakeApp.getPath.mockReturnValue(USER_DATA_PATH);
  vi.mocked(isInstalledBuild).mockReturnValue(true);
  storage = createStorageStub();
  vi.mocked(openStorage).mockReturnValue(storage as unknown as CalendarStorage);
  mcp = createMcpStub();
  vi.mocked(createMcpAccess).mockReturnValue(mcp as unknown as McpAccess);
  tray = createTrayStub();
  startup = createStartupStub();
  application = new MainApplication(tray as unknown as TrayManager, startup as unknown as StartupSequence);
});

afterEach(() => {
  process.argv = originalArgv;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('MainApplication', () => {
  describe('single instance lock', () => {
    it('quits without registering listeners when the lock is not acquired', () => {
      fakeApp.requestSingleInstanceLock.mockReturnValue(false);

      application.run();

      expect(fakeApp.quit).toHaveBeenCalledTimes(1);
      expect(fakeApp.on).not.toHaveBeenCalled();
      expect(fakeApp.whenReady).not.toHaveBeenCalled();
    });

    it('registers all app listeners when the lock is acquired', () => {
      application.run();

      expect([...appListeners.keys()]).toEqual(APP_EVENTS);
      expect(fakeApp.quit).not.toHaveBeenCalled();
    });

    it('ignores the window-all-closed event', () => {
      application.run();

      expect(invokeListener(appListeners, WINDOW_ALL_CLOSED)).toBeUndefined();
      expect(fakeApp.quit).not.toHaveBeenCalled();
    });
  });

  describe('before bootstrap', () => {
    it('ignores window reveal requests without a window', () => {
      application.run();

      expect(() => invokeListener(appListeners, SECOND_INSTANCE)).not.toThrow();
      expect(() => invokeListener(appListeners, ACTIVATE)).not.toThrow();
      expect(FakeBrowserWindow.instances).toHaveLength(NO_WINDOWS);
    });

    it('does not close the database when quitting before storage is opened', () => {
      application.run();

      expect(() => invokeListener(appListeners, WILL_QUIT)).not.toThrow();
      expect(openStorage).not.toHaveBeenCalled();
    });
  });

  describe('bootstrap', () => {
    it('sets a development app user model id and opens the storage in the user data path', async () => {
      await startApplication();

      expect(fakeApp.setAppUserModelId).toHaveBeenCalledWith(DEVELOPMENT_APP_USER_MODEL_ID);
      expect(fakeApp.getPath).toHaveBeenCalledWith(USER_DATA_PATH_NAME);
      expect(openStorage).toHaveBeenCalledWith(USER_DATA_PATH);
    });

    it('sets the installer app user model id when the app is packaged', async () => {
      fakeApp.isPackaged = true;

      await startApplication();

      expect(fakeApp.setAppUserModelId).toHaveBeenCalledWith(APP_USER_MODEL_ID);
    });

    it('does not register autostart when the app is not packaged', async () => {
      await startApplication();

      expect(fakeApp.setLoginItemSettings).not.toHaveBeenCalled();
    });

    it('does not register autostart when the packaged app runs outside its installation', async () => {
      fakeApp.isPackaged = true;
      vi.mocked(isInstalledBuild).mockReturnValue(false);

      await startApplication();

      expect(isInstalledBuild).toHaveBeenCalledWith(USER_DATA_PATH);
      expect(fakeApp.setLoginItemSettings).not.toHaveBeenCalled();
    });

    it('registers a hidden autostart when the installed app is packaged', async () => {
      fakeApp.isPackaged = true;

      await startApplication();

      expect(fakeApp.getPath).toHaveBeenCalledWith(EXECUTABLE_PATH_NAME);
      expect(fakeApp.setLoginItemSettings).toHaveBeenCalledWith({ openAtLogin: true, args: [HIDDEN_LAUNCH_FLAG] });
    });

    it('applies the stored theme and creates the window with the light background', async () => {
      await startApplication();

      expect(fakeNativeTheme.themeSource).toBe(DEFAULT_SETTINGS.theme);
      expect(mainWindow().options).toMatchObject({ backgroundColor: THEME_BACKGROUNDS.light });
      expect(mainWindow().removeMenu).toHaveBeenCalledTimes(1);
      expect(mainWindow().loadFile).toHaveBeenCalledWith(RENDERER_ENTRY_PATH);
    });

    it('sandboxes the renderer and keeps it isolated from node', async () => {
      await startApplication();

      expect(mainWindow().options).toMatchObject({ webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
    });

    it('blocks navigations and new windows of the main window', async () => {
      await startApplication();
      const navigation = { url: FOREIGN_URL, preventDefault: vi.fn() };
      const [openHandler] = mainWindow().webContents.setWindowOpenHandler.mock.calls[FIRST_INDEX] as unknown as [() => unknown];

      invokeListener(webContentsListeners, WILL_NAVIGATE, navigation);

      expect(navigation.preventDefault).toHaveBeenCalledTimes(1);
      expect(openHandler()).toEqual({ action: 'deny' });
    });

    it('creates the window with the dark background when dark colors are used', async () => {
      fakeNativeTheme.shouldUseDarkColors = true;

      await startApplication();

      expect(mainWindow().options).toMatchObject({ backgroundColor: THEME_BACKGROUNDS.dark });
    });

    it('updates the window background when the native theme changes', async () => {
      await startApplication();
      fakeNativeTheme.shouldUseDarkColors = true;

      invokeListener(themeListeners, THEME_UPDATED);

      expect(mainWindow().setBackgroundColor).toHaveBeenCalledWith(THEME_BACKGROUNDS.dark);
    });

    it('ignores native theme changes before the window exists', async () => {
      tray.create.mockImplementation(() => {
        invokeListener(themeListeners, THEME_UPDATED);
        return tray.handlers;
      });

      await startApplication();

      expect(mainWindow().setBackgroundColor).not.toHaveBeenCalled();
    });

    it('runs the startup sequence with automatic updates and the window background', async () => {
      await startApplication();

      expect(storage.settings.getAll).toHaveBeenCalledTimes(1);
      expect(startup.run).toHaveBeenCalledTimes(1);
      expect(startup.options()).toMatchObject({ autoUpdate: true, backgroundColor: THEME_BACKGROUNDS.light });
    });

    it('runs the startup sequence without an update check when automatic updates are disabled', async () => {
      storage.settings.getAll.mockReturnValue({ ...DEFAULT_SETTINGS, autoUpdate: false });

      await startApplication();

      expect(startup.options()).toMatchObject({ autoUpdate: false });
    });

    it('creates the main window only when the startup opens it', async () => {
      startup.run.mockImplementation(() => Promise.resolve());

      await startApplication();

      expect(FakeBrowserWindow.instances).toHaveLength(NO_WINDOWS);
    });

    it('resolves the opened main window once the renderer finished loading', async () => {
      await startApplication();
      const loaded = startup.loaded();

      invokeListener(webContentsListeners, DID_FINISH_LOAD);

      await expect(loaded).resolves.toBeUndefined();
    });
  });

  describe('ipc handlers', () => {
    beforeEach(startApplication);

    it('returns the events of a date range', () => {
      invokeListener(ipcHandlers, IPC_CHANNELS.GET_EVENTS, fromMainWindow(), DATE_RANGE);

      expect(storage.events.getBetween).toHaveBeenCalledWith(DATE_RANGE);
    });

    it('saves an event', () => {
      const saved = invokeListener(ipcHandlers, IPC_CHANNELS.SAVE_EVENT, fromMainWindow(), EVENT_INPUT);

      expect(storage.events.save).toHaveBeenCalledWith(EVENT_INPUT);
      expect(saved).toEqual(EVENT_INPUT);
    });

    it('saves a single occurrence', () => {
      const saved = invokeListener(ipcHandlers, IPC_CHANNELS.SAVE_OCCURRENCE, fromMainWindow(), OCCURRENCE_INPUT);

      expect(storage.events.saveOccurrence).toHaveBeenCalledWith(OCCURRENCE_INPUT);
      expect(saved).toEqual(OCCURRENCE_INPUT);
    });

    it('deletes an event', () => {
      invokeListener(ipcHandlers, IPC_CHANNELS.DELETE_EVENT, fromMainWindow(), EVENT_ID);

      expect(storage.events.delete).toHaveBeenCalledWith(EVENT_ID);
    });

    it('deletes a single occurrence', () => {
      const deleted = invokeListener(ipcHandlers, IPC_CHANNELS.DELETE_OCCURRENCE, fromMainWindow(), OCCURRENCE_REF);

      expect(storage.events.deleteOccurrence).toHaveBeenCalledWith(OCCURRENCE_REF);
      expect(deleted).toBe(true);
    });

    it.each([MALFORMED_DATE_RANGE, null])('rejects the invalid date range %j', (range) => {
      expect(() => invokeListener(ipcHandlers, IPC_CHANNELS.GET_EVENTS, fromMainWindow(), range)).toThrow();
      expect(storage.events.getBetween).not.toHaveBeenCalled();
    });

    it.each([IPC_CHANNELS.SAVE_EVENT, IPC_CHANNELS.SAVE_OCCURRENCE])('rejects an event without a calendar date on %s', (channel) => {
      expect(() => invokeListener(ipcHandlers, channel, fromMainWindow(), MALFORMED_DATE_INPUT)).toThrow();
      expect(storage.events.save).not.toHaveBeenCalled();
      expect(storage.events.saveOccurrence).not.toHaveBeenCalled();
    });

    it('rejects deleting with an id that is not a string', () => {
      expect(() => invokeListener(ipcHandlers, IPC_CHANNELS.DELETE_EVENT, fromMainWindow(), { id: EVENT_ID })).toThrow();
      expect(storage.events.delete).not.toHaveBeenCalled();
    });

    it('rejects deleting an occurrence without a valid occurrence date', () => {
      expect(() => invokeListener(ipcHandlers, IPC_CHANNELS.DELETE_OCCURRENCE, fromMainWindow(), { id: EVENT_ID, occurrenceDate: 'zzz' })).toThrow();
      expect(storage.events.deleteOccurrence).not.toHaveBeenCalled();
    });

    it('rejects requests that do not come from the main window', () => {
      expect(() => invokeListener(ipcHandlers, IPC_CHANNELS.GET_MCP_STATUS, fromForeignSender())).toThrow(UNTRUSTED_SENDER_MESSAGE);
      expect(mcp.status).not.toHaveBeenCalled();
    });

    it('returns the settings', () => {
      expect(invokeListener(ipcHandlers, IPC_CHANNELS.GET_SETTINGS, fromMainWindow())).toBe(DEFAULT_SETTINGS);
    });

    it('returns the app version', () => {
      expect(invokeListener(ipcHandlers, IPC_CHANNELS.GET_APP_VERSION)).toBe(FAKE_APP_VERSION);
    });

    it('returns the mcp status', () => {
      expect(invokeListener(ipcHandlers, IPC_CHANNELS.GET_MCP_STATUS, fromMainWindow())).toBe(MCP_STATUS);
    });

    it('switches the mcp access with the updated settings before answering', async () => {
      const updated = await invokeListener(ipcHandlers, IPC_CHANNELS.UPDATE_SETTINGS, fromMainWindow(), MCP_ENABLED_PATCH);

      expect(mcp.apply).toHaveBeenLastCalledWith(true);
      expect(updated).toEqual({ ...DEFAULT_SETTINGS, ...MCP_ENABLED_PATCH });
    });

    it('updates the settings and applies the new theme', async () => {
      fakeNativeTheme.shouldUseDarkColors = true;

      const updated = await invokeListener(ipcHandlers, IPC_CHANNELS.UPDATE_SETTINGS, fromMainWindow(), DARK_THEME_PATCH);

      expect(storage.settings.update).toHaveBeenCalledWith(DARK_THEME_PATCH);
      expect(updated).toEqual({ ...DEFAULT_SETTINGS, ...DARK_THEME_PATCH });
      expect(fakeNativeTheme.themeSource).toBe(DARK_THEME_PATCH.theme);
      expect(mainWindow().setBackgroundColor).toHaveBeenCalledWith(THEME_BACKGROUNDS.dark);
    });
  });

  describe('window controls', () => {
    it('ignores window control requests without a window', async () => {
      tray.create.mockImplementation(() => {
        Object.values(IPC_CHANNELS).forEach((channel) => ipcListeners.get(channel)?.());
        return tray.handlers;
      });

      await startApplication();

      expect(mainWindow().minimize).not.toHaveBeenCalled();
      expect(mainWindow().maximize).not.toHaveBeenCalled();
      expect(mainWindow().hide).not.toHaveBeenCalled();
    });

    it('minimizes the window', async () => {
      await startApplication();

      invokeListener(ipcListeners, IPC_CHANNELS.WINDOW_MINIMIZE, fromMainWindow());

      expect(mainWindow().minimize).toHaveBeenCalledTimes(1);
    });

    it('maximizes the window when it is not maximized', async () => {
      await startApplication();

      invokeListener(ipcListeners, IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE, fromMainWindow());

      expect(mainWindow().maximize).toHaveBeenCalledTimes(1);
      expect(mainWindow().unmaximize).not.toHaveBeenCalled();
    });

    it('unmaximizes the window when it is maximized', async () => {
      await startApplication();
      mainWindow().isMaximized.mockReturnValue(true);

      invokeListener(ipcListeners, IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE, fromMainWindow());

      expect(mainWindow().unmaximize).toHaveBeenCalledTimes(1);
      expect(mainWindow().maximize).not.toHaveBeenCalled();
    });

    it('ignores window control requests that do not come from the main window', async () => {
      await startApplication();

      invokeListener(ipcListeners, IPC_CHANNELS.WINDOW_HIDE, fromForeignSender());

      expect(mainWindow().hide).not.toHaveBeenCalled();
    });

    it('hides the window', async () => {
      await startApplication();

      invokeListener(ipcListeners, IPC_CHANNELS.WINDOW_HIDE, fromMainWindow());

      expect(mainWindow().hide).toHaveBeenCalledTimes(1);
    });
  });

  describe('window visibility', () => {
    it('shows and focuses the window once the startup finished', async () => {
      await startApplication();

      startup.options().onFinished();

      expect(mainWindow().show).toHaveBeenCalledTimes(1);
      expect(mainWindow().focus).toHaveBeenCalledTimes(1);
      expect(mainWindow().restore).not.toHaveBeenCalled();
    });

    it('stays hidden after the startup when launched with the hidden flag', async () => {
      process.argv = [...originalArgv, HIDDEN_LAUNCH_FLAG];
      await startApplication();

      startup.options().onFinished();

      expect(mainWindow().show).not.toHaveBeenCalled();
      expect(fakeApp.getLoginItemSettings).not.toHaveBeenCalled();
    });

    it('stays hidden after the startup when opened at login', async () => {
      fakeApp.getLoginItemSettings.mockReturnValue({ wasOpenedAtLogin: true });
      await startApplication();

      startup.options().onFinished();

      expect(mainWindow().show).not.toHaveBeenCalled();
    });

    it('restores a minimized window when revealed from the tray', async () => {
      await startApplication();
      mainWindow().isMinimized.mockReturnValue(true);

      tray.handlers.onOpen();

      expect(mainWindow().restore).toHaveBeenCalledTimes(1);
      expect(mainWindow().show).toHaveBeenCalledTimes(1);
      expect(mainWindow().focus).toHaveBeenCalledTimes(1);
    });

    it.each([SECOND_INSTANCE, ACTIVATE])('reveals the window on %s', async (eventName) => {
      await startApplication();

      invokeListener(appListeners, eventName);

      expect(mainWindow().show).toHaveBeenCalledTimes(1);
      expect(mainWindow().focus).toHaveBeenCalledTimes(1);
    });

    it('hides the window instead of closing it while not quitting', async () => {
      await startApplication();
      const nativeEvent = { preventDefault: vi.fn() };

      invokeListener(windowListeners, CLOSE_EVENT, nativeEvent);

      expect(nativeEvent.preventDefault).toHaveBeenCalledTimes(1);
      expect(mainWindow().hide).toHaveBeenCalledTimes(1);
    });

    it('lets the window close while quitting', async () => {
      await startApplication();
      const nativeEvent = { preventDefault: vi.fn() };
      invokeListener(appListeners, BEFORE_QUIT);

      invokeListener(windowListeners, CLOSE_EVENT, nativeEvent);

      expect(nativeEvent.preventDefault).not.toHaveBeenCalled();
      expect(mainWindow().hide).not.toHaveBeenCalled();
    });
  });

  describe('renderer errors', () => {
    beforeEach(startApplication);

    it('logs failed renderer loads', () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      invokeListener(webContentsListeners, DID_FAIL_LOAD, {}, LOAD_ERROR_CODE, LOAD_ERROR_DESCRIPTION);

      expect(consoleError).toHaveBeenCalledWith(expect.any(String), LOAD_ERROR_CODE, LOAD_ERROR_DESCRIPTION);
    });

    it('logs a gone render process', () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      invokeListener(webContentsListeners, RENDER_PROCESS_GONE, {}, GONE_DETAILS);

      expect(consoleError).toHaveBeenCalledWith(expect.any(String), GONE_DETAILS);
    });
  });

  describe('quitting', () => {
    it('stops the scheduler, destroys the tray and quits from the tray', async () => {
      await startApplication();
      const nativeEvent = { preventDefault: vi.fn() };

      tray.handlers.onQuit();
      invokeListener(windowListeners, CLOSE_EVENT, nativeEvent);

      expect(vi.getTimerCount()).toBe(NO_TIMERS);
      expect(tray.destroy).toHaveBeenCalledTimes(1);
      expect(fakeApp.quit).toHaveBeenCalledTimes(1);
      expect(nativeEvent.preventDefault).not.toHaveBeenCalled();
    });

    it('switches the mcp access off and closes the database on will-quit', async () => {
      await startApplication();

      invokeListener(appListeners, WILL_QUIT);

      expect(mcp.apply).toHaveBeenLastCalledWith(false);
      expect(storage.database.$client.close).toHaveBeenCalledTimes(1);
    });
  });

  describe('mcp access', () => {
    it('creates the mcp access for the stored events and applies the stored setting', async () => {
      storage.settings.getAll.mockReturnValue({ ...DEFAULT_SETTINGS, ...MCP_ENABLED_PATCH });

      await startApplication();

      expect(mcpContext()).toMatchObject({ events: storage.events, userDataPath: USER_DATA_PATH, version: FAKE_APP_VERSION, port: MCP_DEFAULT_PORT });
      expect(mcp.apply).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('tells the window to reload when the mcp access changed events', async () => {
      await startApplication();

      mcpContext().onEventsChanged();

      expect(mainWindow().webContents.send).toHaveBeenCalledExactlyOnceWith(IPC_CHANNELS.EVENTS_CHANGED);
    });

    it('ignores changed events while no window exists', async () => {
      startup.run.mockImplementationOnce(() => Promise.resolve());
      await startApplication();

      expect(() => mcpContext().onEventsChanged()).not.toThrow();
      expect(FakeBrowserWindow.instances).toHaveLength(NO_WINDOWS);
    });
  });

  describe('reminders', () => {
    it('shows a notification for a due event and marks it as notified', async () => {
      await startApplication();
      const notification = FakeNotification.instances[FIRST_INDEX];

      expect(FakeNotification.instances).toHaveLength(SINGLE_NOTIFICATION);
      expect(notification.options).toEqual({ title: DUE_EVENT.title, body: DUE_EVENT_BODY });
      expect(notification.show).toHaveBeenCalledTimes(1);
      expect(storage.events.getPendingReminders).toHaveBeenCalledWith(TODAY);
      expect(storage.events.markNotified).toHaveBeenCalledWith(DUE_EVENT.id, DUE_EVENT.date);
    });
  });
});
