import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMcpAccess } from '@main/mcp/createMcpAccess';
import { TOOL_ERRORS, TOOL_NAMES } from '@main/mcp/mcpConstants';
import { openCalendarDatabase, type CalendarDatabase } from '@main/storage/database';
import { EventStore } from '@main/storage/EventStore';
import type { McpAccess } from '@main/mcp/McpAccess';
import type { CalendarEvent } from '@shared/calendarEvent';
import { McpTestClient } from '@tests/support/mcpClient';

const IN_MEMORY = ':memory:';
const ANY_FREE_PORT = 0;
const APP_VERSION = '1.2.3';
const SERVER_NAME = 'simplecalendar';
const SEPTEMBER = { from: '2026-09-01', to: '2026-09-30' };
const MEETING = { title: 'Zahnarzt', date: '2026-09-16', time: '09:00', endTime: '10:00' };
const WEEKLY_MEETING = { title: 'Standup', date: '2026-09-01', time: '09:30', recurrence: { frequency: 'weekly' } };
const WEEKLY_DATES = ['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22', '2026-09-29'];
const SECOND_OCCURRENCE = '2026-09-08';
const RENAMED_TITLE = 'Zahnarzt Dr. Müller';
const UNAUTHORIZED = 401;
const NOT_FOUND = 404;
const FORBIDDEN = 403;
const WRONG_TOKEN = 'wrong-token';
const FOREIGN_ORIGIN = 'https://evil.example';

let directory: string;
let database: CalendarDatabase;
let store: EventStore;
let access: McpAccess;
let onEventsChanged: ReturnType<typeof vi.fn<() => void>>;
let client: McpTestClient;

beforeEach(async () => {
  directory = mkdtempSync(path.join(tmpdir(), 'simplecalendar-mcp-'));
  database = openCalendarDatabase(IN_MEMORY);
  store = new EventStore(database);
  onEventsChanged = vi.fn<() => void>();
  access = createMcpAccess({ events: store, userDataPath: directory, version: APP_VERSION, port: ANY_FREE_PORT, onEventsChanged });
  await access.apply(true);
  const { url, token } = access.status();
  client = new McpTestClient(url, token);
});

afterEach(async () => {
  await access.apply(false);
  database.$client.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('mcp access over http', () => {
  it('introduces itself and lists the calendar tools', async () => {
    const { serverInfo, instructions } = await client.initialize<{ serverInfo: { name: string; version: string }; instructions: string }>();

    expect(serverInfo).toMatchObject({ name: SERVER_NAME, version: APP_VERSION });
    expect(instructions).toContain('Today is ');
    expect(await client.listToolNames()).toEqual(Object.values(TOOL_NAMES));
  });

  it('creates, lists, updates and deletes an event in the store', async () => {
    const created = await client.callToolForJson<CalendarEvent>(TOOL_NAMES.CREATE_EVENT, MEETING);
    expect(store.getBetween(SEPTEMBER)).toEqual([expect.objectContaining({ ...MEETING, id: created.id })]);

    const listed = await client.callToolForJson<CalendarEvent[]>(TOOL_NAMES.LIST_EVENTS, { ...SEPTEMBER, query: 'zahn' });
    expect(listed.map((event) => event.id)).toEqual([created.id]);

    await client.callToolForJson<CalendarEvent>(TOOL_NAMES.UPDATE_EVENT, { id: created.id, title: RENAMED_TITLE });
    expect(store.findById(created.id)).toMatchObject({ ...MEETING, title: RENAMED_TITLE });

    await client.callToolForJson<CalendarEvent>(TOOL_NAMES.DELETE_EVENT, { id: created.id });
    expect(store.getBetween(SEPTEMBER)).toEqual([]);
    expect(onEventsChanged).toHaveBeenCalledTimes(3);
  });

  it('deletes a single occurrence of a series and keeps the rest', async () => {
    const { id } = await client.callToolForJson<CalendarEvent>(TOOL_NAMES.CREATE_EVENT, WEEKLY_MEETING);

    await client.callToolForJson<CalendarEvent>(TOOL_NAMES.DELETE_EVENT, { id, scope: 'occurrence', occurrenceDate: SECOND_OCCURRENCE });

    expect(store.getBetween(SEPTEMBER).map((event) => event.date)).toEqual(WEEKLY_DATES.filter((date) => date !== SECOND_OCCURRENCE));
  });

  it('answers a recurring event without scope with a tool error instead of deleting', async () => {
    const { id } = await client.callToolForJson<CalendarEvent>(TOOL_NAMES.CREATE_EVENT, WEEKLY_MEETING);

    const result = await client.callTool(TOOL_NAMES.DELETE_EVENT, { id });

    expect(result).toMatchObject({ isError: true, content: [{ text: TOOL_ERRORS.SCOPE_REQUIRED }] });
    expect(store.getBetween(SEPTEMBER)).toHaveLength(WEEKLY_DATES.length);
  });

  it('rejects malformed tool input before it reaches the store', async () => {
    const result = await client.callTool(TOOL_NAMES.CREATE_EVENT, { ...MEETING, date: '2026-02-30' });

    expect(result.isError).toBe(true);
    expect(store.getBetween({ from: '2026-01-01', to: '2026-12-31' })).toEqual([]);
    expect(onEventsChanged).not.toHaveBeenCalled();
  });

  it('refuses requests without the token, on other paths and from foreign origins', async () => {
    const { url } = access.status();
    const intruder = new McpTestClient(url, WRONG_TOKEN);
    const elsewhere = new McpTestClient(new URL('/other', url).href, access.status().token);

    expect((await intruder.ping()).status).toBe(UNAUTHORIZED);
    expect((await elsewhere.ping()).status).toBe(NOT_FOUND);
    expect((await client.ping({ Origin: FOREIGN_ORIGIN })).status).toBe(FORBIDDEN);
  });

  it('stops answering once access is switched off', async () => {
    await access.apply(false);

    await expect(client.ping()).rejects.toThrow();
    expect(access.status().state).toBe('stopped');
  });
});
