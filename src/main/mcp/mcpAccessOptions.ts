import type { McpEndpoint } from './mcpEndpoint';

export interface McpAccessOptions {
  port: number;
  token: string;
  createEndpoint: () => McpEndpoint;
}
