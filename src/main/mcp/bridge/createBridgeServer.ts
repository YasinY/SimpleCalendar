import { Server } from '@modelcontextprotocol/server';
import { BRIDGE_CLIENT_NAME, BRIDGE_VERSION, CALL_TOOL_METHOD, LIST_TOOLS_METHOD } from './bridgeConstants';
import type { RemoteTools } from './remoteTools';

const BRIDGE_INFO = { name: BRIDGE_CLIENT_NAME, version: BRIDGE_VERSION };

export function createBridgeServer(remote: RemoteTools): Server {
  const server = new Server(remote.getServerVersion() ?? BRIDGE_INFO, { capabilities: { tools: {} }, instructions: remote.getInstructions() });
  server.setRequestHandler(LIST_TOOLS_METHOD, ({ params }) => remote.listTools(params));
  server.setRequestHandler(CALL_TOOL_METHOD, ({ params }) => remote.callTool(params));
  return server;
}
