import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { CREATE_EVENT_SCHEMA, DELETE_EVENT_SCHEMA, LIST_EVENTS_SCHEMA, UPDATE_EVENT_SCHEMA } from './eventToolSchemas';
import { MCP_INSTRUCTIONS_PREFIX, MCP_INSTRUCTIONS_SUFFIX, MCP_SERVER_NAME, MCP_SERVER_TITLE, TOOL_DESCRIPTIONS, TOOL_NAMES, TOOL_TITLES } from './mcpConstants';
import { toIsoDate } from '@shared/isoDate';
import type { CalendarToolService } from './CalendarToolService';

const TEXT_CONTENT = 'text';

function respond(outcome: unknown): CallToolResult {
  return { content: [{ type: TEXT_CONTENT, text: JSON.stringify(outcome) }] };
}

export function createCalendarMcpServer(tools: CalendarToolService, version: string): McpServer {
  const instructions = MCP_INSTRUCTIONS_PREFIX + toIsoDate(new Date()) + MCP_INSTRUCTIONS_SUFFIX;
  const server = new McpServer({ name: MCP_SERVER_NAME, title: MCP_SERVER_TITLE, version }, { instructions });

  server.registerTool(
    TOOL_NAMES.LIST_EVENTS,
    { title: TOOL_TITLES.LIST_EVENTS, description: TOOL_DESCRIPTIONS.LIST_EVENTS, inputSchema: LIST_EVENTS_SCHEMA, annotations: { readOnlyHint: true } },
    (query) => respond(tools.list(query))
  );
  server.registerTool(
    TOOL_NAMES.CREATE_EVENT,
    { title: TOOL_TITLES.CREATE_EVENT, description: TOOL_DESCRIPTIONS.CREATE_EVENT, inputSchema: CREATE_EVENT_SCHEMA, annotations: { destructiveHint: false } },
    (draft) => respond(tools.create(draft))
  );
  server.registerTool(
    TOOL_NAMES.UPDATE_EVENT,
    { title: TOOL_TITLES.UPDATE_EVENT, description: TOOL_DESCRIPTIONS.UPDATE_EVENT, inputSchema: UPDATE_EVENT_SCHEMA, annotations: { destructiveHint: true } },
    ({ id, occurrenceDate, scope, ...changes }) => respond(tools.update({ id, occurrenceDate, scope }, changes))
  );
  server.registerTool(
    TOOL_NAMES.DELETE_EVENT,
    { title: TOOL_TITLES.DELETE_EVENT, description: TOOL_DESCRIPTIONS.DELETE_EVENT, inputSchema: DELETE_EVENT_SCHEMA, annotations: { destructiveHint: true } },
    (selector) => respond(tools.remove(selector))
  );
  return server;
}
