import { describe, expect, it } from 'vitest';
import { MCP_DEFAULT_PORT, MCP_PORT_ENV_VARIABLE } from '@main/mcp/mcpConstants';
import { resolveMcpPort } from '@main/mcp/mcpPort';

const OVERRIDE_PORT = 51234;
const ANY_FREE_PORT = 0;

function envWith(value: string): NodeJS.ProcessEnv {
  return { [MCP_PORT_ENV_VARIABLE]: value };
}

describe('resolveMcpPort', () => {
  it('uses the default port without an override', () => {
    expect(resolveMcpPort({})).toBe(MCP_DEFAULT_PORT);
  });

  it('uses a valid override', () => {
    expect(resolveMcpPort(envWith(String(OVERRIDE_PORT)))).toBe(OVERRIDE_PORT);
  });

  it('allows zero to let the system pick a free port', () => {
    expect(resolveMcpPort(envWith(String(ANY_FREE_PORT)))).toBe(ANY_FREE_PORT);
  });

  it.each(['abc', '-1', '65536', '80.5'])('falls back to the default for the invalid override %s', (value) => {
    expect(resolveMcpPort(envWith(value))).toBe(MCP_DEFAULT_PORT);
  });
});
