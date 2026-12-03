import { MCP_HOST, MCP_PATH, MCP_START_FAILED_MESSAGE, MCP_STATES, MCP_URL_SCHEME } from './mcpConstants';
import type { McpAccessOptions } from './mcpAccessOptions';
import type { McpEndpoint } from './mcpEndpoint';
import type { McpState } from '@shared/mcpState';
import type { McpStatus } from '@shared/mcpStatus';

const PORT_SEPARATOR = ':';

export class McpAccess {
  readonly #token: string;
  readonly #createEndpoint: () => McpEndpoint;
  #port: number;
  #state: McpState = MCP_STATES.STOPPED;
  #endpoint: McpEndpoint | null = null;
  #pending: Promise<void> = Promise.resolve();

  constructor({ port, token, createEndpoint }: McpAccessOptions) {
    this.#port = port;
    this.#token = token;
    this.#createEndpoint = createEndpoint;
  }

  apply(enabled: boolean): Promise<void> {
    this.#pending = this.#pending.then(() => (enabled ? this.#start() : this.#stop()));
    return this.#pending;
  }

  status(): McpStatus {
    return { state: this.#state, url: MCP_URL_SCHEME + MCP_HOST + PORT_SEPARATOR + this.#port + MCP_PATH, token: this.#token };
  }

  async #start(): Promise<void> {
    if (this.#endpoint) return;
    const endpoint = this.#createEndpoint();
    try {
      this.#port = await endpoint.start();
    } catch (error) {
      console.error(MCP_START_FAILED_MESSAGE, error);
      this.#state = MCP_STATES.FAILED;
      return;
    }
    this.#endpoint = endpoint;
    this.#state = MCP_STATES.RUNNING;
  }

  async #stop(): Promise<void> {
    const endpoint = this.#endpoint;
    this.#endpoint = null;
    this.#state = MCP_STATES.STOPPED;
    await endpoint?.stop();
  }
}
