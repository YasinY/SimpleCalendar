import { BRIDGE_FAILED_MESSAGE } from './mcp/bridge/bridgeConstants';
import { runBridge } from './mcp/bridge/runBridge';

runBridge(process.env).catch((error: unknown) => {
  console.error(BRIDGE_FAILED_MESSAGE, error);
  process.exit(1);
});
