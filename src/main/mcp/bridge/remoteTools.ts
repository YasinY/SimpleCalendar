import type { Client } from '@modelcontextprotocol/client';

export type RemoteTools = Pick<Client, 'listTools' | 'callTool' | 'getServerVersion' | 'getInstructions'>;
