import { z } from 'zod';
import { isoDateSchema } from '@main/validation/eventFieldSchemas';
import { MAX_EVENT_ID_LENGTH, MAX_TIME_LENGTH } from '@main/validation/eventLimits';
import type { EventInput } from '@shared/eventInput';

// only the fields the storage cannot normalize are checked here, everything else is cleaned up by toStoredEvent
const EVENT_KEY_FIELDS_SCHEMA = z.looseObject({
  id: z.string().max(MAX_EVENT_ID_LENGTH).nullable().optional(),
  occurrenceDate: isoDateSchema.nullable().optional(),
  date: isoDateSchema,
  time: z.string().max(MAX_TIME_LENGTH),
  title: z.unknown()
});

export const EVENT_ID_SCHEMA = z.string().max(MAX_EVENT_ID_LENGTH);

export const DATE_RANGE_SCHEMA = z.object({ from: z.string(), to: isoDateSchema });

export const OCCURRENCE_REF_SCHEMA = z.object({ id: EVENT_ID_SCHEMA, occurrenceDate: isoDateSchema });

export function parseEventInput(input: unknown): EventInput {
  return EVENT_KEY_FIELDS_SCHEMA.parse(input) as EventInput;
}
