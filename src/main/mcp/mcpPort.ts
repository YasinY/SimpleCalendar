import { MCP_DEFAULT_PORT, MCP_PORT_ENV_VARIABLE } from './mcpConstants';

const LOWEST_PORT = 0;
const HIGHEST_PORT = 65535;

export function resolveMcpPort(env: NodeJS.ProcessEnv): number {
  const override = env[MCP_PORT_ENV_VARIABLE];
  if (override === undefined) return MCP_DEFAULT_PORT;
  const parsed = Number(override);
  if (!Number.isInteger(parsed) || parsed < LOWEST_PORT || parsed > HIGHEST_PORT) return MCP_DEFAULT_PORT;
  return parsed;
}
