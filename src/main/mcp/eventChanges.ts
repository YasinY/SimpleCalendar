import type { EventInput } from '@shared/eventInput';

export type EventChanges = Partial<Omit<EventInput, 'id' | 'occurrenceDate'>>;
