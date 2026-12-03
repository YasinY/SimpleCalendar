import { z } from 'zod';
import { FIELD_DESCRIPTIONS } from './mcpConstants';
import { isoDateSchema, MINIMUM_RECURRENCE_INTERVAL, timeSchema } from '@main/validation/eventFieldSchemas';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@main/validation/eventLimits';
import { EVENT_COLOR_IDS } from '@shared/eventColorIds';
import { RECURRENCE_FREQUENCIES } from '@shared/recurrenceFrequency';
import { REMINDER_MINUTES } from '@shared/reminderMinutes';

const SERIES_SCOPES = ['occurrence', 'series'] as const;
const MINIMUM_TEXT_LENGTH = 1;

function isoDate(description: string) {
  return isoDateSchema.describe(description);
}

function time(description: string) {
  return timeSchema.describe(description);
}

const recurrence = z
  .object({
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    interval: z.number().int().min(MINIMUM_RECURRENCE_INTERVAL).default(MINIMUM_RECURRENCE_INTERVAL).describe(FIELD_DESCRIPTIONS.INTERVAL),
    until: isoDate(FIELD_DESCRIPTIONS.UNTIL).nullable().default(null)
  })
  .describe(FIELD_DESCRIPTIONS.RECURRENCE);

const title = z.string().min(MINIMUM_TEXT_LENGTH).max(MAX_TITLE_LENGTH).describe(FIELD_DESCRIPTIONS.TITLE);
const startDate = isoDate(FIELD_DESCRIPTIONS.START_DATE);

const optionalEventFields = {
  time: time(FIELD_DESCRIPTIONS.START_TIME).optional(),
  endDate: isoDate(FIELD_DESCRIPTIONS.END_DATE).nullable().optional(),
  endTime: time(FIELD_DESCRIPTIONS.END_TIME).nullable().optional(),
  allDay: z.boolean().describe(FIELD_DESCRIPTIONS.ALL_DAY).optional(),
  notes: z.string().max(MAX_NOTES_LENGTH).describe(FIELD_DESCRIPTIONS.NOTES).optional(),
  color: z.enum(EVENT_COLOR_IDS).describe(FIELD_DESCRIPTIONS.COLOR).nullable().optional(),
  reminderMinutes: z.literal(REMINDER_MINUTES).describe(FIELD_DESCRIPTIONS.REMINDER).nullable().optional(),
  recurrence: recurrence.nullable().optional()
};

const selectorFields = {
  id: z.string().min(MINIMUM_TEXT_LENGTH).describe(FIELD_DESCRIPTIONS.ID),
  occurrenceDate: isoDate(FIELD_DESCRIPTIONS.OCCURRENCE_DATE).optional(),
  scope: z.enum(SERIES_SCOPES).describe(FIELD_DESCRIPTIONS.SCOPE).optional()
};

export const LIST_EVENTS_SCHEMA = z.object({
  from: isoDate(FIELD_DESCRIPTIONS.FROM),
  to: isoDate(FIELD_DESCRIPTIONS.TO),
  query: z.string().describe(FIELD_DESCRIPTIONS.QUERY).optional()
});

export const CREATE_EVENT_SCHEMA = z.object({ title, date: startDate, ...optionalEventFields });

export const UPDATE_EVENT_SCHEMA = z.object({ ...selectorFields, title: title.optional(), date: startDate.optional(), ...optionalEventFields });

export const DELETE_EVENT_SCHEMA = z.object(selectorFields);
