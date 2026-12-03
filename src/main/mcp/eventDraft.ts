import type { EventChanges } from './eventChanges';

export type EventDraft = EventChanges & { title: string; date: string };
