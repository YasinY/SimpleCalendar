import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadOrCreateMcpToken } from '@main/mcp/mcpToken';

const TOKEN_FILE_NAME = 'mcp-token.json';
const FILE_ENCODING = 'utf8';
const URL_SAFE_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const STORED_TOKEN = 'stored-token';

let directory: string;
let filePath: string;

beforeEach(() => {
  directory = mkdtempSync(path.join(tmpdir(), 'simplecalendar-token-'));
  filePath = path.join(directory, TOKEN_FILE_NAME);
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

describe('loadOrCreateMcpToken', () => {
  it('creates a random url-safe token and persists it', () => {
    const token = loadOrCreateMcpToken(filePath);

    expect(token).toMatch(URL_SAFE_TOKEN);
    expect(JSON.parse(readFileSync(filePath, FILE_ENCODING))).toBe(token);
  });

  it('keeps the token across restarts', () => {
    expect(loadOrCreateMcpToken(filePath)).toBe(loadOrCreateMcpToken(filePath));
  });

  it('reuses a stored token', () => {
    writeFileSync(filePath, JSON.stringify(STORED_TOKEN));

    expect(loadOrCreateMcpToken(filePath)).toBe(STORED_TOKEN);
  });

  it.each(['""', '42', 'not json'])('replaces the unusable stored content %s', (content) => {
    writeFileSync(filePath, content);

    expect(loadOrCreateMcpToken(filePath)).toMatch(URL_SAFE_TOKEN);
  });
});
