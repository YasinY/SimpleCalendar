import { existsSync } from 'node:fs';
import path from 'node:path';
import { UNINSTALLER_FILE_NAME } from './constants';

export function isInstalledBuild(executablePath: string): boolean {
  return existsSync(path.join(path.dirname(executablePath), UNINSTALLER_FILE_NAME));
}
