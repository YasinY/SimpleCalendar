import { randomBytes } from 'node:crypto';
import { MCP_TOKEN_BYTES } from './mcpConstants';
import { readJsonFile, writeJsonFile } from '@main/storage/jsonFile';

const TOKEN_ENCODING = 'base64url';

function isUsableToken(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function loadOrCreateMcpToken(filePath: string): string {
  const stored = readJsonFile<unknown>(filePath, null);
  if (isUsableToken(stored)) return stored;
  const token = randomBytes(MCP_TOKEN_BYTES).toString(TOKEN_ENCODING);
  writeJsonFile(filePath, token);
  return token;
}
