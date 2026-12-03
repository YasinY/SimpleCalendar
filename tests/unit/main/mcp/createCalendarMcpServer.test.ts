import { createMcpHandler } from '@modelcontextprotocol/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarToolError } from '@main/mcp/CalendarToolError';
import { createCalendarMcpServer } from '@main/mcp/createCalendarMcpServer';
import { TOOL_NAMES } from '@main/mcp/mcpConstants';
import type { CalendarToolService } from '@main/mcp/CalendarToolService';
import { createCalendarEvent } from '@tests/support/calendarEventFactory';
import { McpTestClient, textOf } from '@tests/support/mcpClient';

const ENDPOINT = 'http://127.0.0.1/mcp';
const VERSION = '1.2.3';
const NOW = new Date(2026, 8, 16, 9, 0, 0, 0);
const EVENT = createCalendarEvent();
const SEPTEMBER = { from: '2026-09-01', to: '2026-09-30' };
const TOOL_FAILURE = 'tool failure';
const UNEXPECTED_FAILURE = 'database is locked';

function createToolsStub() {
  return {
    list: vi.fn<CalendarToolService['list']>(() => [EVENT]),
    create: vi.fn<CalendarToolService['create']>(() => EVENT),
    update: vi.fn<CalendarToolService['update']>(() => EVENT),
    remove: vi.fn<CalendarToolService['remove']>(() => EVENT)
  };
}

let tools: ReturnType<typeof createToolsStub>;
let client: McpTestClient;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  tools = createToolsStub();
  const handler = createMcpHandler(() => createCalendarMcpServer(tools as unknown as CalendarToolService, VERSION));
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => handler.fetch(new Request(url, init)));
  client = new McpTestClient(ENDPOINT, '');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('createCalendarMcpServer', () => {
  it('announces the app version and today in its instructions', async () => {
    const { serverInfo, instructions } = await client.initialize<{ serverInfo: { version: string }; instructions: string }>();

    expect(serverInfo.version).toBe(VERSION);
    expect(instructions).toContain('Today is 2026-09-16.');
  });

  it('answers list_events with the events as json', async () => {
    const result = await client.callTool(TOOL_NAMES.LIST_EVENTS, SEPTEMBER);

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textOf(result))).toEqual([EVENT]);
    expect(tools.list).toHaveBeenCalledExactlyOnceWith(SEPTEMBER);
  });

  it('passes a draft to create_event', async () => {
    const draft = { title: 'Kino', date: '2026-09-20', time: '20:00' };

    expect(await client.callToolForJson(TOOL_NAMES.CREATE_EVENT, draft)).toEqual(EVENT);
    expect(tools.create).toHaveBeenCalledExactlyOnceWith(draft);
  });

  it('splits update_event input into selector and changes', async () => {
    await client.callToolForJson(TOOL_NAMES.UPDATE_EVENT, { id: EVENT.id, scope: 'series', occurrenceDate: '2026-09-08', title: 'Neu', color: null });

    expect(tools.update).toHaveBeenCalledExactlyOnceWith({ id: EVENT.id, scope: 'series', occurrenceDate: '2026-09-08' }, { title: 'Neu', color: null });
  });

  it('passes the selector to delete_event', async () => {
    await client.callToolForJson(TOOL_NAMES.DELETE_EVENT, { id: EVENT.id });

    expect(tools.remove).toHaveBeenCalledExactlyOnceWith({ id: EVENT.id });
  });

  it('reports a calendar tool error as readable tool failure', async () => {
    tools.remove.mockImplementation(() => {
      throw new CalendarToolError(TOOL_FAILURE);
    });

    expect(await client.callTool(TOOL_NAMES.DELETE_EVENT, { id: EVENT.id })).toMatchObject({ isError: true, content: [{ text: TOOL_FAILURE }] });
  });

  it('reports unexpected errors as tool failure as well', async () => {
    tools.list.mockImplementation(() => {
      throw new Error(UNEXPECTED_FAILURE);
    });

    const result = await client.callTool(TOOL_NAMES.LIST_EVENTS, SEPTEMBER);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain(UNEXPECTED_FAILURE);
  });
});
