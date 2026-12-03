import path from 'node:path';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { CalendarToolService } from './CalendarToolService';
import { createCalendarMcpServer } from './createCalendarMcpServer';
import { McpAccess } from './McpAccess';
import { MCP_TOKEN_FILE_NAME } from './mcpConstants';
import { McpHttpServer } from './McpHttpServer';
import { loadOrCreateMcpToken } from './mcpToken';
import type { McpAccessContext } from './mcpAccessContext';

export function createMcpAccess({ events, userDataPath, version, port, onEventsChanged }: McpAccessContext): McpAccess {
  const tools = new CalendarToolService(events, onEventsChanged);
  const handler = toNodeHandler(createMcpHandler(() => createCalendarMcpServer(tools, version)));
  const token = loadOrCreateMcpToken(path.join(userDataPath, MCP_TOKEN_FILE_NAME));
  return new McpAccess({ port, token, createEndpoint: () => new McpHttpServer(port, token, handler) });
}
