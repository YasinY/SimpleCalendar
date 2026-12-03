import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UNINSTALLER_FILE_NAME } from '@main/constants';
import { isInstalledBuild } from '@main/installedBuild';

const BUILD_DIR_PREFIX = 'simplecalendar-build-';
const EXECUTABLE_FILE_NAME = 'SimpleCalendar.exe';
const EMPTY_FILE = '';

let buildDir: string;
let executablePath: string;

beforeEach(() => {
  buildDir = mkdtempSync(path.join(tmpdir(), BUILD_DIR_PREFIX));
  executablePath = path.join(buildDir, EXECUTABLE_FILE_NAME);
});

afterEach(() => {
  rmSync(buildDir, { recursive: true, force: true });
});

describe('isInstalledBuild', () => {
  it('treats a build without an uninstaller next to the executable as not installed', () => {
    expect(isInstalledBuild(executablePath)).toBe(false);
  });

  it('treats a build with the uninstaller next to the executable as installed', () => {
    writeFileSync(path.join(buildDir, UNINSTALLER_FILE_NAME), EMPTY_FILE);

    expect(isInstalledBuild(executablePath)).toBe(true);
  });
});
