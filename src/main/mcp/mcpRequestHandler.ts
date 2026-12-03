import type { IncomingMessage, ServerResponse } from 'node:http';

export type McpRequestHandler = (request: IncomingMessage, response: ServerResponse) => Promise<void>;
