import type { McpState } from './mcpState';

export interface McpStatus {
  state: McpState;
  url: string;
  token: string;
}
