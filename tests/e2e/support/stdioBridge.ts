import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';
import electronExecutablePath from 'electron';
import { PROJECT_ROOT } from './coveragePaths';

const BRIDGE_ENTRY = path.join(PROJECT_ROOT, 'out', 'main', 'mcpBridge.js');
const RUN_AS_NODE_ENV_VARIABLE = 'ELECTRON_RUN_AS_NODE';
const RUN_AS_NODE = '1';
const BRIDGE_URL_ENV_VARIABLE = 'SIMPLECALENDAR_MCP_URL';
const BRIDGE_TOKEN_ENV_VARIABLE = 'SIMPLECALENDAR_MCP_TOKEN';
const JSON_RPC_VERSION = '2.0';
const LINE_BREAK = '\n';
const PROTOCOL_VERSION = '2025-06-18';
const CLIENT_INFO = { name: 'simplecalendar-e2e', version: '1.0.0' };
const BRIDGE_CLOSED = 'bridge closed before answering';
const METHODS = { INITIALIZE: 'initialize', INITIALIZED: 'notifications/initialized' } as const;
const LINE_EVENT = 'line';
const CLOSE_EVENT = 'close';
const FIRST_ID = 1;

interface JsonRpcMessage {
  id?: number;
  result?: unknown;
}

export class StdioBridge {
  readonly #process: ChildProcessWithoutNullStreams;
  readonly #pending = new Map<number, (result: unknown) => void>();
  #nextId = FIRST_ID;

  constructor(url: string, token: string) {
    this.#process = spawn(electronExecutablePath as unknown as string, [BRIDGE_ENTRY], {
      env: { ...process.env, [RUN_AS_NODE_ENV_VARIABLE]: RUN_AS_NODE, [BRIDGE_URL_ENV_VARIABLE]: url, [BRIDGE_TOKEN_ENV_VARIABLE]: token }
    });
    createInterface(this.#process.stdout).on(LINE_EVENT, (line) => this.#receive(JSON.parse(line) as JsonRpcMessage));
  }

  request<T>(method: string, params: unknown): Promise<T> {
    const id = this.#nextId++;
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, resolve as (result: unknown) => void);
      this.#process.once(CLOSE_EVENT, () => reject(new Error(BRIDGE_CLOSED)));
      this.#send({ jsonrpc: JSON_RPC_VERSION, id, method, params });
    });
  }

  async initialize(): Promise<{ serverInfo: { name: string } }> {
    const result = await this.request<{ serverInfo: { name: string } }>(METHODS.INITIALIZE, { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO });
    this.#send({ jsonrpc: JSON_RPC_VERSION, method: METHODS.INITIALIZED });
    return result;
  }

  close(): void {
    this.#process.kill();
  }

  #send(message: unknown): void {
    this.#process.stdin.write(JSON.stringify(message) + LINE_BREAK);
  }

  #receive({ id, result }: JsonRpcMessage): void {
    if (id === undefined) return;
    this.#pending.get(id)?.(result);
    this.#pending.delete(id);
  }
}
