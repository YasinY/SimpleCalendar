import { describe, expect, it } from 'vitest';
import { CREATE_EVENT_SCHEMA, DELETE_EVENT_SCHEMA, LIST_EVENTS_SCHEMA, UPDATE_EVENT_SCHEMA } from '@main/mcp/eventToolSchemas';
import { VALIDATION_MESSAGES } from '@main/validation/eventFieldSchemas';
import { EVENT_COLORS } from '@renderer/events/eventColors';
import { REMINDER_NONE_VALUE, REMINDER_OPTIONS } from '@renderer/constants';

const MINIMAL_EVENT = { title: 'Zahnarzt', date: '2026-09-16' };
const TOO_LONG_TITLE = 'x'.repeat(121);
const TOO_LONG_NOTES = 'x'.repeat(501);

function firstMessage(schema: typeof CREATE_EVENT_SCHEMA, input: unknown): string | undefined {
  return schema.safeParse(input).error?.issues[0].message;
}

describe('event tool schemas', () => {
  it('accepts a minimal event and leaves absent fields absent', () => {
    expect(CREATE_EVENT_SCHEMA.parse(MINIMAL_EVENT)).toEqual(MINIMAL_EVENT);
  });

  it('completes a recurrence with its default interval and open end', () => {
    const parsed = CREATE_EVENT_SCHEMA.parse({ ...MINIMAL_EVENT, recurrence: { frequency: 'monthly' } });

    expect(parsed.recurrence).toEqual({ frequency: 'monthly', interval: 1, until: null });
  });

  it.each(['16.09.2026', '2026-9-16', '2026-09-16T09:00'])('rejects the malformed date %s', (date) => {
    expect(firstMessage(CREATE_EVENT_SCHEMA, { ...MINIMAL_EVENT, date })).toBe(VALIDATION_MESSAGES.DATE_FORMAT);
  });

  it.each(['2026-02-30', '2026-13-01', '2026-00-10'])('rejects the date %s that is not in the calendar', (date) => {
    expect(firstMessage(CREATE_EVENT_SCHEMA, { ...MINIMAL_EVENT, date })).toBe(VALIDATION_MESSAGES.DATE_UNKNOWN);
  });

  it.each(['00:00', '09:05', '23:59'])('accepts the time %s', (time) => {
    expect(CREATE_EVENT_SCHEMA.safeParse({ ...MINIMAL_EVENT, time }).success).toBe(true);
  });

  it.each(['24:00', '9:00', '09:60', '09:00:00'])('rejects the malformed time %s', (time) => {
    expect(firstMessage(CREATE_EVENT_SCHEMA, { ...MINIMAL_EVENT, time })).toBe(VALIDATION_MESSAGES.TIME_FORMAT);
  });

  it('offers exactly the colors and reminders of the event dialog', () => {
    const colors = EVENT_COLORS.map(({ id }) => id);
    const reminders = REMINDER_OPTIONS.filter(({ value }) => value !== REMINDER_NONE_VALUE).map(({ value }) => Number(value));

    expect(colors.every((color) => CREATE_EVENT_SCHEMA.safeParse({ ...MINIMAL_EVENT, color }).success)).toBe(true);
    expect(reminders.every((reminderMinutes) => CREATE_EVENT_SCHEMA.safeParse({ ...MINIMAL_EVENT, reminderMinutes }).success)).toBe(true);
    expect(CREATE_EVENT_SCHEMA.safeParse({ ...MINIMAL_EVENT, color: 'pink' }).success).toBe(false);
    expect(CREATE_EVENT_SCHEMA.safeParse({ ...MINIMAL_EVENT, reminderMinutes: 7 }).success).toBe(false);
  });

  it.each([
    { title: '' },
    { title: TOO_LONG_TITLE },
    { notes: TOO_LONG_NOTES },
    { recurrence: { frequency: 'hourly' } },
    { recurrence: { frequency: 'daily', interval: 0 } },
    { recurrence: { frequency: 'daily', interval: 1.5 } }
  ])('rejects the invalid field %o', (field) => {
    expect(CREATE_EVENT_SCHEMA.safeParse({ ...MINIMAL_EVENT, ...field }).success).toBe(false);
  });

  it('allows clearing optional fields with null on update', () => {
    const cleared = { id: 'event-1', endDate: null, endTime: null, color: null, reminderMinutes: null, recurrence: null };

    expect(UPDATE_EVENT_SCHEMA.parse(cleared)).toEqual(cleared);
  });

  it('requires an id to update or delete and validates the selector', () => {
    expect(UPDATE_EVENT_SCHEMA.safeParse({ title: 'Neu' }).success).toBe(false);
    expect(DELETE_EVENT_SCHEMA.safeParse({ id: '' }).success).toBe(false);
    expect(DELETE_EVENT_SCHEMA.safeParse({ id: 'event-1', scope: 'all' }).success).toBe(false);
    expect(DELETE_EVENT_SCHEMA.parse({ id: 'event-1', scope: 'occurrence', occurrenceDate: '2026-09-08' })).toEqual({ id: 'event-1', scope: 'occurrence', occurrenceDate: '2026-09-08' });
  });

  it('requires both ends of a list range', () => {
    expect(LIST_EVENTS_SCHEMA.safeParse({ from: '2026-09-01' }).success).toBe(false);
    expect(LIST_EVENTS_SCHEMA.parse({ from: '2026-09-01', to: '2026-09-30', query: 'arzt' })).toEqual({ from: '2026-09-01', to: '2026-09-30', query: 'arzt' });
  });
});
