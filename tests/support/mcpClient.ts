const JSON_RPC_VERSION = '2.0';
const LEGACY_PROTOCOL_VERSION = '2025-06-18';
const HTTP_POST = 'POST';
const MCP_ACCEPT = 'application/json, text/event-stream';
const JSON_CONTENT_TYPE = 'application/json';
const EVENT_STREAM_CONTENT_TYPE = 'text/event-stream';
const CONTENT_TYPE_HEADER = 'content-type';
const BEARER_PREFIX = 'Bearer ';
const SSE_DATA_PREFIX = 'data: ';
const LINE_BREAK = '\n';
const CLIENT_INFO = { name: 'simplecalendar-tests', version: '1.0.0' };
const METHODS = { INITIALIZE: 'initialize', LIST_TOOLS: 'tools/list', CALL_TOOL: 'tools/call', PING: 'ping' } as const;
const FIRST_ID = 1;
const FIRST_CONTENT = 0;
const NO_RESULT = 'mcp response carried no result';

export interface McpToolResult {
  isError?: boolean;
  content: { type: string; text: string }[];
}

interface JsonRpcResponse {
  result?: unknown;
  error?: unknown;
}

function parseEventStream(body: string): JsonRpcResponse {
  const dataLine = body.split(LINE_BREAK).findLast((line) => line.startsWith(SSE_DATA_PREFIX) && line.length > SSE_DATA_PREFIX.length);
  if (dataLine === undefined) throw new Error(NO_RESULT);
  return JSON.parse(dataLine.slice(SSE_DATA_PREFIX.length)) as JsonRpcResponse;
}

export function textOf(result: McpToolResult): string {
  return result.content[FIRST_CONTENT].text;
}

export class McpTestClient {
  readonly #url: string;
  readonly #token: string;
  #nextId = FIRST_ID;

  constructor(url: string, token: string) {
    this.#url = url;
    this.#token = token;
  }

  post(body: unknown, headers: Record<string, string> = {}): Promise<Response> {
    return fetch(this.#url, {
      method: HTTP_POST,
      headers: { 'Content-Type': JSON_CONTENT_TYPE, Accept: MCP_ACCEPT, Authorization: BEARER_PREFIX + this.#token, ...headers },
      body: JSON.stringify(body)
    });
  }

  ping(headers: Record<string, string> = {}): Promise<Response> {
    return this.post({ jsonrpc: JSON_RPC_VERSION, id: this.#nextId++, method: METHODS.PING }, headers);
  }

  async request<T>(method: string, params: unknown): Promise<T> {
    const response = await this.post({ jsonrpc: JSON_RPC_VERSION, id: this.#nextId++, method, params });
    const body = await response.text();
    const isStream = response.headers.get(CONTENT_TYPE_HEADER)?.includes(EVENT_STREAM_CONTENT_TYPE) === true;
    const message = isStream ? parseEventStream(body) : (JSON.parse(body) as JsonRpcResponse);
    if (message.result === undefined) throw new Error(JSON.stringify(message.error ?? body));
    return message.result as T;
  }

  initialize<T>(): Promise<T> {
    return this.request<T>(METHODS.INITIALIZE, { protocolVersion: LEGACY_PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO });
  }

  listToolNames(): Promise<string[]> {
    return this.request<{ tools: { name: string }[] }>(METHODS.LIST_TOOLS, {}).then(({ tools }) => tools.map((tool) => tool.name));
  }

  callTool(name: string, toolArguments: unknown): Promise<McpToolResult> {
    return this.request<McpToolResult>(METHODS.CALL_TOOL, { name, arguments: toolArguments });
  }

  async callToolForJson<T>(name: string, toolArguments: unknown): Promise<T> {
    const result = await this.callTool(name, toolArguments);
    if (result.isError) throw new Error(textOf(result));
    return JSON.parse(textOf(result)) as T;
  }

  async callToolForError(name: string, toolArguments: unknown): Promise<string | undefined> {
    const result = await this.callTool(name, toolArguments);
    return result.isError ? textOf(result) : undefined;
  }
}
