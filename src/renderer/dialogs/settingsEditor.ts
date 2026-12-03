import type { McpStatus } from '@shared/mcpStatus';
import type { Settings } from '@shared/settings';

export interface SettingsEditor {
  open(settings: Settings): void;
  close(): void;
  showVersion(version: string): void;
  showMcpStatus(status: McpStatus): void;
}
