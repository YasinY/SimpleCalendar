import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { serveStdio, type StdioServerHandle } from '@modelcontextprotocol/server/stdio';
import { BRIDGE_CLIENT_NAME, BRIDGE_CONFIGURATION_MISSING, BRIDGE_TOKEN_ENV_VARIABLE, BRIDGE_URL_ENV_VARIABLE, BRIDGE_VERSION } from './bridgeConstants';
import { createBridgeServer } from './createBridgeServer';
import type { Transport } from '@modelcontextprotocol/server';

export async function runBridge(env: NodeJS.ProcessEnv, transport?: Transport): Promise<StdioServerHandle> {
  const url = env[BRIDGE_URL_ENV_VARIABLE];
  const token = env[BRIDGE_TOKEN_ENV_VARIABLE];
  if (!url || !token) throw new Error(BRIDGE_CONFIGURATION_MISSING);
  const remote = new Client({ name: BRIDGE_CLIENT_NAME, version: BRIDGE_VERSION });
  await remote.connect(new StreamableHTTPClientTransport(new URL(url), { authProvider: { token: async () => token } }));
  return serveStdio(() => createBridgeServer(remote), { transport });
}
