import type { EventToolStore } from './eventToolStore';

export interface McpAccessContext {
  events: EventToolStore;
  userDataPath: string;
  version: string;
  port: number;
  onEventsChanged: () => void;
}
