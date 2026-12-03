import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { McpAccess } from '@main/mcp/McpAccess';
import { MCP_START_FAILED_MESSAGE } from '@main/mcp/mcpConstants';
import type { McpEndpoint } from '@main/mcp/mcpEndpoint';

const CONFIGURED_PORT = 47821;
const BOUND_PORT = 50123;
const TOKEN = 'token';
const CONFIGURED_URL = 'http://127.0.0.1:47821/mcp';
const BOUND_URL = 'http://127.0.0.1:50123/mcp';
const PORT_IN_USE = new Error('EADDRINUSE');

function createEndpointStub() {
  return {
    start: vi.fn<McpEndpoint['start']>(async () => BOUND_PORT),
    stop: vi.fn<McpEndpoint['stop']>(async () => {})
  };
}

let endpoint: ReturnType<typeof createEndpointStub>;
let createEndpoint: ReturnType<typeof vi.fn<() => McpEndpoint>>;
let access: McpAccess;

beforeEach(() => {
  endpoint = createEndpointStub();
  createEndpoint = vi.fn<() => McpEndpoint>(() => endpoint);
  access = new McpAccess({ port: CONFIGURED_PORT, token: TOKEN, createEndpoint });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('McpAccess', () => {
  it('is stopped at the configured address until it is enabled', () => {
    expect(access.status()).toEqual({ state: 'stopped', url: CONFIGURED_URL, token: TOKEN });
    expect(createEndpoint).not.toHaveBeenCalled();
  });

  it('starts the endpoint and reports the bound address', async () => {
    await access.apply(true);

    expect(endpoint.start).toHaveBeenCalledOnce();
    expect(access.status()).toEqual({ state: 'running', url: BOUND_URL, token: TOKEN });
  });

  it('keeps the running endpoint when it is enabled again', async () => {
    await access.apply(true);
    await access.apply(true);

    expect(createEndpoint).toHaveBeenCalledOnce();
  });

  it('stops the endpoint when it is disabled', async () => {
    await access.apply(true);
    await access.apply(false);

    expect(endpoint.stop).toHaveBeenCalledOnce();
    expect(access.status().state).toBe('stopped');
  });

  it('stays stopped when it is disabled without running', async () => {
    await access.apply(false);

    expect(access.status().state).toBe('stopped');
    expect(createEndpoint).not.toHaveBeenCalled();
  });

  it('reports a failed start, logs it and retries on the next enable', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    endpoint.start.mockRejectedValueOnce(PORT_IN_USE);

    await access.apply(true);
    expect(access.status()).toEqual({ state: 'failed', url: CONFIGURED_URL, token: TOKEN });
    expect(logError).toHaveBeenCalledExactlyOnceWith(MCP_START_FAILED_MESSAGE, PORT_IN_USE);

    await access.apply(true);
    expect(access.status().state).toBe('running');
  });

  it('applies overlapping requests in order', async () => {
    void access.apply(true);
    await access.apply(false);

    expect(endpoint.start).toHaveBeenCalledOnce();
    expect(endpoint.stop).toHaveBeenCalledOnce();
    expect(access.status().state).toBe('stopped');
  });
});
