import type { EventStore } from '@main/storage/EventStore';

export type EventToolStore = Pick<EventStore, 'getBetween' | 'findById' | 'save' | 'saveOccurrence' | 'delete' | 'deleteOccurrence'>;
