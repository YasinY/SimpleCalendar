import { z } from 'zod';
import { fromIsoDate, toIsoDate } from '@shared/isoDate';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const MINIMUM_RECURRENCE_INTERVAL = 1;

export const VALIDATION_MESSAGES = {
  DATE_FORMAT: 'Expected a date as yyyy-mm-dd',
  DATE_UNKNOWN: 'This date does not exist in the calendar',
  TIME_FORMAT: 'Expected a time as HH:mm'
} as const;

function existsInCalendar(isoDate: string): boolean {
  return toIsoDate(fromIsoDate(isoDate)) === isoDate;
}

export const isoDateSchema = z.string().regex(ISO_DATE_PATTERN, VALIDATION_MESSAGES.DATE_FORMAT).refine(existsInCalendar, VALIDATION_MESSAGES.DATE_UNKNOWN);

export const timeSchema = z.string().regex(TIME_PATTERN, VALIDATION_MESSAGES.TIME_FORMAT);

export function isIsoDate(value: unknown): value is string {
  return isoDateSchema.safeParse(value).success;
}

export function isTime(value: unknown): value is string {
  return timeSchema.safeParse(value).success;
}
