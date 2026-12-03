import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { localhostHostValidation, localhostOriginValidation } from '@modelcontextprotocol/node';
import { AUTHENTICATE_CHALLENGE, AUTHENTICATE_HEADER, AUTHORIZATION_SCHEME_PREFIX, HTTP_STATUS, MCP_HOST, MCP_PATH } from './mcpConstants';
import type { AddressInfo } from 'node:net';
import type { McpEndpoint } from './mcpEndpoint';
import type { McpRequestHandler } from './mcpRequestHandler';

const HASH_ALGORITHM = 'sha256';
const ERROR_EVENT = 'error';
const NO_AUTHORIZATION = '';
const QUERY_SEPARATOR = '?';
const PATH_PART = 0;

function digest(value: string): Buffer {
  return createHash(HASH_ALGORITHM).update(value).digest();
}

function requestPath(request: IncomingMessage): string {
  return (request.url as string).split(QUERY_SEPARATOR)[PATH_PART];
}

function reject(response: ServerResponse, status: number, headers: Record<string, string> = {}): void {
  response.writeHead(status, headers).end();
}

export class McpHttpServer implements McpEndpoint {
  readonly #port: number;
  readonly #expectedAuthorization: Buffer;
  readonly #handler: McpRequestHandler;
  readonly #validateHost = localhostHostValidation();
  readonly #validateOrigin = localhostOriginValidation();
  readonly #server = createServer((request, response) => void this.#serve(request, response));

  constructor(port: number, token: string, handler: McpRequestHandler) {
    this.#port = port;
    this.#expectedAuthorization = digest(AUTHORIZATION_SCHEME_PREFIX + token);
    this.#handler = handler;
  }

  start(): Promise<number> {
    const server = this.#server;
    return new Promise((resolve, reject) => {
      server.once(ERROR_EVENT, reject);
      server.listen(this.#port, MCP_HOST, () => resolve((server.address() as AddressInfo).port));
    });
  }

  stop(): Promise<void> {
    const server = this.#server;
    server.closeAllConnections();
    return new Promise((resolve) => server.close(() => resolve()));
  }

  async #serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (!this.#validateHost(request, response) || !this.#validateOrigin(request, response)) return;
    if (requestPath(request) !== MCP_PATH) return reject(response, HTTP_STATUS.NOT_FOUND);
    if (!this.#isAuthorized(request)) return reject(response, HTTP_STATUS.UNAUTHORIZED, { [AUTHENTICATE_HEADER]: AUTHENTICATE_CHALLENGE });
    await this.#handler(request, response);
  }

  #isAuthorized(request: IncomingMessage): boolean {
    return timingSafeEqual(digest(request.headers.authorization ?? NO_AUTHORIZATION), this.#expectedAuthorization);
  }
}
