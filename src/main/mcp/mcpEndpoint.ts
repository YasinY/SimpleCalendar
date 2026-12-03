export interface McpEndpoint {
  start(): Promise<number>;
  stop(): Promise<void>;
}
