import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BRIDGE_CONFIGURATION_MISSING, BRIDGE_TOKEN_ENV_VARIABLE, BRIDGE_URL_ENV_VARIABLE } from '@main/mcp/bridge/bridgeConstants';
import { createBridgeServer } from '@main/mcp/bridge/createBridgeServer';
import { runBridge } from '@main/mcp/bridge/runBridge';
import { createMcpAccess } from '@main/mcp/createMcpAccess';
import { TOOL_NAMES } from '@main/mcp/mcpConstants';
import { openCalendarDatabase, type CalendarDatabase } from '@main/storage/database';
import { EventStore } from '@main/storage/EventStore';
import type { RemoteTools } from '@main/mcp/bridge/remoteTools';
import type { McpAccess } from '@main/mcp/McpAccess';

const IN_MEMORY = ':memory:';
const ANY_FREE_PORT = 0;
const APP_VERSION = '1.2.3';
const SERVER_NAME = 'simplecalendar';
const BRIDGE_NAME = 'simplecalendar-stdio-bridge';
const DESKTOP_CLIENT = { name: 'desktop-client', version: '1.0.0' };
const SEPTEMBER = { from: '2026-09-01', to: '2026-09-30' };
const MEETING = { title: 'Zahnarzt', date: '2026-09-16', time: '09:00' };
const NOTHING_CHANGED = () => {};

let directory: string;
let database: CalendarDatabase;
let store: EventStore;
let access: McpAccess;
let desktop: Client;
let closeBridge: () => Promise<void>;

function bridgeEnvironment(): NodeJS.ProcessEnv {
  const { url, token } = access.status();
  return { [BRIDGE_URL_ENV_VARIABLE]: url, [BRIDGE_TOKEN_ENV_VARIABLE]: token };
}

async function connectDesktopThroughBridge(): Promise<void> {
  const [desktopSide, bridgeSide] = InMemoryTransport.createLinkedPair();
  const bridge = await runBridge(bridgeEnvironment(), bridgeSide);
  closeBridge = () => bridge.close();
  await desktop.connect(desktopSide);
}

beforeEach(async () => {
  directory = mkdtempSync(path.join(tmpdir(), 'simplecalendar-bridge-'));
  database = openCalendarDatabase(IN_MEMORY);
  store = new EventStore(database);
  access = createMcpAccess({ events: store, userDataPath: directory, version: APP_VERSION, port: ANY_FREE_PORT, onEventsChanged: NOTHING_CHANGED });
  await access.apply(true);
  desktop = new Client(DESKTOP_CLIENT);
  closeBridge = async () => {};
});

afterEach(async () => {
  await desktop.close();
  await closeBridge();
  await access.apply(false);
  database.$client.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('stdio bridge', () => {
  it('presents the calendar server and its tools to a stdio client', async () => {
    await connectDesktopThroughBridge();

    expect(desktop.getServerVersion()).toMatchObject({ name: SERVER_NAME, version: APP_VERSION });
    expect(desktop.getInstructions()).toContain('Today is ');
    expect((await desktop.listTools()).tools.map((tool) => tool.name)).toEqual(Object.values(TOOL_NAMES));
  });

  it('forwards tool calls to the running calendar', async () => {
    await connectDesktopThroughBridge();

    const result = await desktop.callTool({ name: TOOL_NAMES.CREATE_EVENT, arguments: MEETING });

    expect(result.isError).toBeFalsy();
    expect(store.getBetween(SEPTEMBER)).toEqual([expect.objectContaining(MEETING)]);
  });

  it.each([{}, { [BRIDGE_URL_ENV_VARIABLE]: 'http://127.0.0.1:1/mcp' }, { [BRIDGE_TOKEN_ENV_VARIABLE]: 'token' }])('refuses to start with the incomplete configuration %o', async (env) => {
    await expect(runBridge(env)).rejects.toThrow(BRIDGE_CONFIGURATION_MISSING);
  });

  it('fails to start while the calendar does not answer', async () => {
    const environment = bridgeEnvironment();
    await access.apply(false);

    await expect(runBridge(environment)).rejects.toThrow();
  });

  it('fails to start with a wrong token', async () => {
    await expect(runBridge({ ...bridgeEnvironment(), [BRIDGE_TOKEN_ENV_VARIABLE]: 'wrong' })).rejects.toThrow();
  });
});

describe('createBridgeServer', () => {
  it('introduces itself as the bridge while the remote server is unknown', async () => {
    const remote: RemoteTools = {
      listTools: async () => ({ tools: [] }),
      callTool: async () => ({ content: [] }),
      getServerVersion: () => undefined,
      getInstructions: () => undefined
    };
    const [desktopSide, bridgeSide] = InMemoryTransport.createLinkedPair();
    await createBridgeServer(remote).connect(bridgeSide);

    await desktop.connect(desktopSide);

    expect(desktop.getServerVersion()).toMatchObject({ name: BRIDGE_NAME });
    expect((await desktop.listTools()).tools).toEqual([]);
  });
});
