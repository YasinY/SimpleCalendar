import { request, type RequestOptions } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { McpHttpServer } from '@main/mcp/McpHttpServer';
import type { McpRequestHandler } from '@main/mcp/mcpRequestHandler';

const ANY_FREE_PORT = 0;
const TOKEN = 'secret-token';
const AUTHORIZATION = 'Bearer ' + TOKEN;
const HANDLED_BODY = 'handled';
const OK = 200;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CHALLENGE_HEADER = 'www-authenticate';
const CHALLENGE = 'Bearer realm="SimpleCalendar"';
const LOCAL_ORIGIN = 'http://localhost:3000';
const FOREIGN_ORIGIN = 'https://evil.example';
const FOREIGN_HOST = 'evil.example';

const servers: McpHttpServer[] = [];

function createHandler() {
  return vi.fn<McpRequestHandler>(async (_request, response) => {
    response.writeHead(OK).end(HANDLED_BODY);
  });
}

async function startServer(handler: McpRequestHandler = createHandler(), port = ANY_FREE_PORT): Promise<string> {
  const server = new McpHttpServer(port, TOKEN, handler);
  servers.push(server);
  return 'http://127.0.0.1:' + (await server.start());
}

function get(url: string, headers: Record<string, string> = { Authorization: AUTHORIZATION }): Promise<Response> {
  return fetch(url, { headers });
}

function statusFor(url: string, options: RequestOptions): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    request(url, { headers: { Authorization: AUTHORIZATION }, ...options }, (response) => resolve(response.statusCode))
      .on('error', reject)
      .end();
  });
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

describe('McpHttpServer', () => {
  it('hands authorized requests on the mcp path to the handler', async () => {
    const handler = createHandler();
    const origin = await startServer(handler);

    const response = await get(origin + '/mcp?session=1', { Authorization: AUTHORIZATION, Origin: LOCAL_ORIGIN });

    expect(response.status).toBe(OK);
    expect(await response.text()).toBe(HANDLED_BODY);
    expect(handler).toHaveBeenCalledOnce();
  });

  it.each([
    ['a missing token', {}],
    ['a wrong token', { Authorization: 'Bearer wrong' }],
    ['a token without the bearer scheme', { Authorization: TOKEN }]
  ])('challenges %s without calling the handler', async (_case, headers) => {
    const handler = createHandler();
    const origin = await startServer(handler);

    const response = await get(origin + '/mcp', headers);

    expect(response.status).toBe(UNAUTHORIZED);
    expect(response.headers.get(CHALLENGE_HEADER)).toBe(CHALLENGE);
    expect(handler).not.toHaveBeenCalled();
  });

  it('answers other paths with not found', async () => {
    const handler = createHandler();
    const origin = await startServer(handler);

    expect((await get(origin + '/')).status).toBe(NOT_FOUND);
    expect(handler).not.toHaveBeenCalled();
  });

  it('refuses browser requests from foreign origins', async () => {
    const handler = createHandler();
    const origin = await startServer(handler);

    expect((await get(origin + '/mcp', { Authorization: AUTHORIZATION, Origin: FOREIGN_ORIGIN })).status).toBe(FORBIDDEN);
    expect(handler).not.toHaveBeenCalled();
  });

  it('refuses requests that address a foreign host name', async () => {
    const handler = createHandler();
    const origin = await startServer(handler);

    expect(await statusFor(origin + '/mcp', { headers: { Authorization: AUTHORIZATION, Host: FOREIGN_HOST } })).toBe(FORBIDDEN);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each(['//', '/mcp/../mcp', '*', '/MCP'])('answers the unusual request target %s with not found', async (target) => {
    const handler = createHandler();
    const origin = await startServer(handler);

    expect(await statusFor(origin, { path: target })).toBe(NOT_FOUND);
    expect(handler).not.toHaveBeenCalled();
  });

  it('rejects the start when the port is already taken', async () => {
    const origin = await startServer();
    const taken = Number(new URL(origin).port);

    await expect(new McpHttpServer(taken, TOKEN, createHandler()).start()).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });

  it('stops answering after stop and tolerates repeated stops', async () => {
    const server = new McpHttpServer(ANY_FREE_PORT, TOKEN, createHandler());
    const origin = 'http://127.0.0.1:' + (await server.start());

    await server.stop();
    await server.stop();

    await expect(get(origin + '/mcp')).rejects.toThrow();
  });

  it('tolerates a stop without a start', async () => {
    await expect(new McpHttpServer(ANY_FREE_PORT, TOKEN, createHandler()).stop()).resolves.toBeUndefined();
  });
});
