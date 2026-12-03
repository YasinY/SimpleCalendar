import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo, type Server } from 'node:net';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { closeCalendar, DEFAULT_LAUNCH_OPTIONS, expect, launchCalendar, test } from './support/calendarFixture';
import { showView, VIEW_BUTTONS } from './support/calendarViewHelpers';
import { openSettings, saveSettings, SETTINGS_SELECTORS } from './support/settingsDialogActions';
import { StdioBridge } from './support/stdioBridge';
import { createUserData, launchInUserData, quitAndWaitForExit, removeUserData } from './support/userDataLaunch';
import { McpTestClient } from '../support/mcpClient';
import { TOOL_ERRORS, TOOL_NAMES } from '@main/mcp/mcpConstants';
import type { CalendarEvent } from '@shared/calendarEvent';
import type { McpStatus } from '@shared/mcpStatus';
import type { Settings } from '@shared/settings';

const SETTINGS_FILE_NAME = 'settings.json';
const TOKEN_FILE_NAME = 'mcp-token.json';
const FILE_ENCODING = 'utf8';
const LOOPBACK = '127.0.0.1';
const ANY_FREE_PORT = 0;
const TODAY_CELL = '.day--today';
const EVENT_PILL = '.event';
const EVENT_TITLE = '.event__title';
const SETTINGS_DIALOG = SETTINGS_SELECTORS.OVERLAY + ' .dialog';
const SETTINGS_SCREENSHOT = 'settings-mcp.png';
const STATE_LABELS = { STOPPED: 'Ausgeschaltet', RUNNING: 'Aktiv', FAILED: 'Start fehlgeschlagen: Der Port ist bereits belegt.' } as const;
const LOCAL_MCP_URL = /^http:\/\/127\.0\.0\.1:\d+\/mcp$/;
const URL_SAFE_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const SEEDED_TOKEN = 'seeded-token';
const WRONG_TOKEN_SUFFIX = 'x';
const OTHER_PATH = '/other';
const FOREIGN_ORIGIN = 'https://evil.example';
const HTTP_STATUS = { UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404 } as const;
const ALL_TOOL_NAMES = Object.values(TOOL_NAMES);
const SERVER_NAME = 'simplecalendar';
const BRIDGE_METHODS = { LIST_TOOLS: 'tools/list', CALL_TOOL: 'tools/call' } as const;
const CREATED_TITLE = 'Vom Assistenten angelegt';
const RENAMED_TITLE = 'Vom Assistenten umbenannt';
const BLANK_TITLE = '   ';
const UNKNOWN_ID = 'unknown-id';
const NOTE_QUERY = 'einkaufen';
const IMPOSSIBLE_DATE = '2026-02-30';
const OVERSIZED_RANGE = { from: '2026-01-01', to: '2027-01-03' };
const SCOPES = { OCCURRENCE: 'occurrence', SERIES: 'series' } as const;
const LISTENING_EVENT = 'listening';
const CLOSE_EVENT = 'close';
const RUNNING_STATE = 'running';
const START_TIME = '10:00';
const END_TIME = '11:00';
const EARLIER_TIME = '09:00';
const ISO_DATE_LENGTH = 10;
const MILLISECONDS_PER_MINUTE = 60000;

const SEPTEMBER = { from: '2026-09-01', to: '2026-09-30' };
const DATES = {
  SERIES_START: '2026-09-01',
  SECOND_OCCURRENCE: '2026-09-08',
  THIRD_OCCURRENCE: '2026-09-15',
  NO_OCCURRENCE: '2026-09-09',
  MOVED_OCCURRENCE: '2026-09-10',
  SHIFTED_THIRD_OCCURRENCE: '2026-09-16',
  TRIP_START: '2026-09-20',
  TRIP_END: '2026-09-22',
  MOVED_TRIP_START: '2026-09-21',
  MOVED_TRIP_END: '2026-09-23',
  BEFORE_TRIP: '2026-09-19'
} as const;
const SHIFTED_SERIES_DATES = ['2026-09-02', '2026-09-09', DATES.SHIFTED_THIRD_OCCURRENCE, '2026-09-23', '2026-09-30'];
const WEEKLY = { frequency: 'weekly' } as const;
const SERIES = { title: 'Standup', date: DATES.SERIES_START, time: START_TIME, endTime: END_TIME, recurrence: WEEKLY };
const TRIP = { title: 'Reise', date: DATES.TRIP_START, endDate: DATES.TRIP_END, allDay: true };
const SAME_DAY_NOTE = { title: 'Notiz', date: DATES.SECOND_OCCURRENCE, time: EARLIER_TIME, notes: 'Einkaufen' };

interface Connection {
  url: string;
  token: string;
}

function todayIso(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * MILLISECONDS_PER_MINUTE).toISOString().slice(0, ISO_DATE_LENGTH);
}

function readStoredSettings(userData: string): Settings {
  return JSON.parse(readFileSync(path.join(userData, SETTINGS_FILE_NAME), FILE_ENCODING)) as Settings;
}

async function readConnection(page: Page, expectedState: string): Promise<Connection> {
  await openSettings(page);
  await expect(page.locator(SETTINGS_SELECTORS.MCP_STATE)).toHaveText(expectedState);
  const url = await page.locator(SETTINGS_SELECTORS.MCP_URL).innerText();
  const token = await page.locator(SETTINGS_SELECTORS.MCP_TOKEN).innerText();
  await page.locator(SETTINGS_SELECTORS.CANCEL).click();
  return { url, token };
}

async function enableAccess(page: Page): Promise<Connection> {
  await saveSettings(page, { mcpEnabled: true });
  await expect(page.locator(SETTINGS_SELECTORS.OVERLAY)).toBeHidden();
  return readConnection(page, STATE_LABELS.RUNNING);
}

async function connectAssistant(page: Page): Promise<McpTestClient> {
  const { url, token } = await enableAccess(page);
  return new McpTestClient(url, token);
}

function create(assistant: McpTestClient, draft: object): Promise<CalendarEvent> {
  return assistant.callToolForJson<CalendarEvent>(TOOL_NAMES.CREATE_EVENT, draft);
}

function update(assistant: McpTestClient, changes: object): Promise<CalendarEvent> {
  return assistant.callToolForJson<CalendarEvent>(TOOL_NAMES.UPDATE_EVENT, changes);
}

async function listDates(assistant: McpTestClient, query?: string): Promise<string[]> {
  const events = await assistant.callToolForJson<CalendarEvent[]>(TOOL_NAMES.LIST_EVENTS, { ...SEPTEMBER, query });
  return events.map((event) => event.date);
}

async function occupyPort(): Promise<Server> {
  const blocker = createServer().listen(ANY_FREE_PORT, LOOPBACK);
  await once(blocker, LISTENING_EVENT);
  return blocker;
}

test('keeps ai access switched off by default and shows the selectable address and token', async ({ calendar: { page } }, testInfo) => {
  await openSettings(page);
  const token = page.locator(SETTINGS_SELECTORS.MCP_TOKEN);

  await expect(page.locator(SETTINGS_SELECTORS.MCP_ENABLED)).not.toBeChecked();
  await expect(page.locator(SETTINGS_SELECTORS.MCP_STATE)).toHaveText(STATE_LABELS.STOPPED);
  await expect(page.locator(SETTINGS_SELECTORS.MCP_URL)).toHaveText(LOCAL_MCP_URL);
  await expect(token).toHaveText(URL_SAFE_TOKEN);

  await token.click();
  expect(await page.evaluate(() => String(getSelection()))).toBe(await token.innerText());
  await page.locator(SETTINGS_DIALOG).screenshot({ path: testInfo.outputPath(SETTINGS_SCREENSHOT) });
});

test('shows events an assistant creates, renames and deletes without reloading', async ({ calendar: { page, userData } }) => {
  const assistant = await connectAssistant(page);
  const pill = page.locator(TODAY_CELL).locator(EVENT_PILL);
  expect(readStoredSettings(userData).mcpEnabled).toBe(true);
  expect(await assistant.listToolNames()).toEqual(ALL_TOOL_NAMES);

  const created = await create(assistant, { title: CREATED_TITLE, date: todayIso(), time: START_TIME });
  await expect(pill.locator(EVENT_TITLE)).toHaveText(CREATED_TITLE);

  await update(assistant, { id: created.id, title: RENAMED_TITLE });
  await expect(pill.locator(EVENT_TITLE)).toHaveText(RENAMED_TITLE);

  await assistant.callToolForJson<CalendarEvent>(TOOL_NAMES.DELETE_EVENT, { id: created.id });
  await expect(pill).toHaveCount(0);
});

test('changes and deletes single occurrences and whole series only with an explicit scope', async ({ calendar: { page } }) => {
  const assistant = await connectAssistant(page);
  const { id } = await create(assistant, SERIES);
  await create(assistant, SAME_DAY_NOTE);
  const occurrence = { id, scope: SCOPES.OCCURRENCE, occurrenceDate: DATES.SECOND_OCCURRENCE };

  expect(await assistant.callToolForError(TOOL_NAMES.UPDATE_EVENT, { id, title: RENAMED_TITLE })).toBe(TOOL_ERRORS.SCOPE_REQUIRED);
  expect(await assistant.callToolForError(TOOL_NAMES.DELETE_EVENT, { id, scope: SCOPES.OCCURRENCE })).toBe(TOOL_ERRORS.OCCURRENCE_DATE_REQUIRED);
  expect(await assistant.callToolForError(TOOL_NAMES.DELETE_EVENT, { ...occurrence, occurrenceDate: DATES.NO_OCCURRENCE })).toBe(TOOL_ERRORS.OCCURRENCE_NOT_FOUND);
  expect(await assistant.callToolForError(TOOL_NAMES.DELETE_EVENT, { id: UNKNOWN_ID })).toBe(TOOL_ERRORS.EVENT_NOT_FOUND);

  const detached = await update(assistant, { ...occurrence, date: DATES.MOVED_OCCURRENCE });
  expect(detached).toMatchObject({ date: DATES.MOVED_OCCURRENCE, time: START_TIME, endTime: END_TIME, recurrence: null });
  expect(detached.id).not.toBe(id);

  const shifted = await update(assistant, { id, scope: SCOPES.SERIES, occurrenceDate: DATES.THIRD_OCCURRENCE, date: DATES.SHIFTED_THIRD_OCCURRENCE });
  expect(shifted.recurrence).toMatchObject(WEEKLY);
  await update(assistant, { id, scope: SCOPES.SERIES, title: RENAMED_TITLE });
  expect(await listDates(assistant, RENAMED_TITLE)).toEqual(SHIFTED_SERIES_DATES);

  await assistant.callToolForJson(TOOL_NAMES.DELETE_EVENT, { id, scope: SCOPES.OCCURRENCE, occurrenceDate: DATES.SHIFTED_THIRD_OCCURRENCE });
  expect(await listDates(assistant, RENAMED_TITLE)).toEqual(SHIFTED_SERIES_DATES.filter((date) => date !== DATES.SHIFTED_THIRD_OCCURRENCE));

  await assistant.callToolForJson(TOOL_NAMES.DELETE_EVENT, { id, scope: SCOPES.SERIES });
  expect(await listDates(assistant)).toEqual([SAME_DAY_NOTE.date, DATES.MOVED_OCCURRENCE]);
  expect(await listDates(assistant, NOTE_QUERY)).toEqual([SAME_DAY_NOTE.date]);
});

test('keeps events consistent and explains what is wrong with a request', async ({ calendar: { page } }) => {
  const assistant = await connectAssistant(page);
  const trip = await create(assistant, TRIP);
  const draft = { title: CREATED_TITLE, date: DATES.TRIP_START, time: START_TIME };

  expect(await update(assistant, { id: trip.id, date: DATES.MOVED_TRIP_START })).toMatchObject({ date: DATES.MOVED_TRIP_START, endDate: DATES.MOVED_TRIP_END });
  expect(await assistant.callToolForError(TOOL_NAMES.UPDATE_EVENT, { id: trip.id, allDay: false })).toBe(TOOL_ERRORS.TIME_REQUIRED);
  expect(await update(assistant, { id: trip.id, allDay: false, time: START_TIME })).toMatchObject({ allDay: false, time: START_TIME });

  expect(await assistant.callToolForError(TOOL_NAMES.CREATE_EVENT, { ...draft, time: undefined })).toBe(TOOL_ERRORS.TIME_REQUIRED);
  expect(await assistant.callToolForError(TOOL_NAMES.CREATE_EVENT, { ...draft, title: BLANK_TITLE })).toBe(TOOL_ERRORS.TITLE_REQUIRED);
  expect(await assistant.callToolForError(TOOL_NAMES.CREATE_EVENT, { ...draft, endDate: DATES.BEFORE_TRIP })).toBe(TOOL_ERRORS.END_DATE_BEFORE_START);
  expect(await assistant.callToolForError(TOOL_NAMES.CREATE_EVENT, { ...draft, endTime: EARLIER_TIME })).toBe(TOOL_ERRORS.END_TIME_NOT_AFTER_START);
  expect(await assistant.callToolForError(TOOL_NAMES.CREATE_EVENT, { ...draft, recurrence: { ...WEEKLY, until: DATES.BEFORE_TRIP } })).toBe(TOOL_ERRORS.UNTIL_BEFORE_START);
  expect(await assistant.callToolForError(TOOL_NAMES.CREATE_EVENT, { ...draft, date: IMPOSSIBLE_DATE })).toBeDefined();

  expect(await assistant.callToolForError(TOOL_NAMES.LIST_EVENTS, { from: SEPTEMBER.to, to: SEPTEMBER.from })).toBe(TOOL_ERRORS.RANGE_REVERSED);
  expect(await assistant.callToolForError(TOOL_NAMES.LIST_EVENTS, OVERSIZED_RANGE)).toBe(TOOL_ERRORS.RANGE_TOO_LARGE);
  expect(await listDates(assistant)).toEqual([DATES.MOVED_TRIP_START]);
});

test('refuses strangers and stops answering once access is switched off', async ({ calendar: { page } }) => {
  const { url, token } = await enableAccess(page);
  const assistant = new McpTestClient(url, token);

  expect((await new McpTestClient(url, token + WRONG_TOKEN_SUFFIX).ping()).status).toBe(HTTP_STATUS.UNAUTHORIZED);
  expect((await fetch(url)).status).toBe(HTTP_STATUS.UNAUTHORIZED);
  expect((await new McpTestClient(new URL(OTHER_PATH, url).href, token).ping()).status).toBe(HTTP_STATUS.NOT_FOUND);
  expect((await assistant.ping({ Origin: FOREIGN_ORIGIN })).status).toBe(HTTP_STATUS.FORBIDDEN);

  await saveSettings(page, { mcpEnabled: false });
  await readConnection(page, STATE_LABELS.STOPPED);
  await expect(assistant.ping()).rejects.toThrow();
});

test('serves stdio clients through the bundled bridge', async ({ calendar: { page } }) => {
  const { url, token } = await enableAccess(page);
  const bridge = new StdioBridge(url, token);

  try {
    expect((await bridge.initialize()).serverInfo.name).toBe(SERVER_NAME);
    const { tools } = await bridge.request<{ tools: { name: string }[] }>(BRIDGE_METHODS.LIST_TOOLS, {});
    expect(tools.map((tool) => tool.name)).toEqual(ALL_TOOL_NAMES);

    await bridge.request(BRIDGE_METHODS.CALL_TOOL, { name: TOOL_NAMES.CREATE_EVENT, arguments: { title: CREATED_TITLE, date: todayIso(), allDay: true } });
    await expect(page.locator(TODAY_CELL).locator(EVENT_TITLE)).toHaveText(CREATED_TITLE);
  } finally {
    bridge.close();
  }
});

test.describe('with ai access enabled in the stored settings', () => {
  test.use({ calendarLaunch: { ...DEFAULT_LAUNCH_OPTIONS, settings: { mcpEnabled: true } } });

  test('answers from launch on and keeps answering when other settings change', async ({ calendar: { page } }) => {
    const { url, token } = await readConnection(page, STATE_LABELS.RUNNING);

    await showView(page, VIEW_BUTTONS.WEEK);

    expect(await new McpTestClient(url, token).listToolNames()).toEqual(ALL_TOOL_NAMES);
    await openSettings(page);
    await expect(page.locator(SETTINGS_SELECTORS.MCP_ENABLED)).toBeChecked();
  });
});

test('keeps the stored token across launches', async () => {
  const userData = createUserData({ [TOKEN_FILE_NAME]: JSON.stringify(SEEDED_TOKEN), [SETTINGS_FILE_NAME]: JSON.stringify({ mcpEnabled: true }) });
  const { app, page } = await launchInUserData(userData);

  try {
    const { url, token, state }: McpStatus = await page.evaluate(() => window.calendarApi.getMcpStatus());
    expect({ token, state }).toEqual({ token: SEEDED_TOKEN, state: RUNNING_STATE });
    expect(await new McpTestClient(url, SEEDED_TOKEN).listToolNames()).toEqual(ALL_TOOL_NAMES);
  } finally {
    await quitAndWaitForExit(app);
    removeUserData(userData);
  }
});

test('reports a failed start while the port is taken and recovers once it is free', async () => {
  const blocker = await occupyPort();
  const mcpPort = (blocker.address() as AddressInfo).port;
  const running = await launchCalendar({ ...DEFAULT_LAUNCH_OPTIONS, settings: { mcpEnabled: true }, mcpPort });

  try {
    await readConnection(running.page, STATE_LABELS.FAILED);

    blocker.close();
    await once(blocker, CLOSE_EVENT);
    await saveSettings(running.page, { mcpEnabled: true });
    const { url, token } = await readConnection(running.page, STATE_LABELS.RUNNING);

    expect(new URL(url).port).toBe(String(mcpPort));
    expect(await new McpTestClient(url, token).listToolNames()).toEqual(ALL_TOOL_NAMES);
  } finally {
    await closeCalendar(running);
  }
});
