import { describe, expect, it } from 'vitest';
import { DATE_RANGE_SCHEMA, EVENT_ID_SCHEMA, OCCURRENCE_REF_SCHEMA, parseEventInput } from '@main/ipc/ipcSchemas';
import { MAX_EVENT_ID_LENGTH } from '@main/validation/eventLimits';

const START_DATE = '2026-09-16';
const MINIMAL_EVENT = { title: 'Zahnarzt', date: START_DATE, time: '09:00' };
const UNNORMALIZED_EVENT = { ...MINIMAL_EVENT, id: null, occurrenceDate: null, endDate: '', endTime: '', title: 42, reminderMinutes: Number.NaN, recurrence: 'weekly' };
const OPEN_RANGE = { from: '', to: '9999-12-31' };
const TOO_LONG_ID = 'x'.repeat(MAX_EVENT_ID_LENGTH + 1);

describe('ipc schemas', () => {
  it('accepts a minimal event and leaves absent fields absent', () => {
    expect(parseEventInput(MINIMAL_EVENT)).toEqual(MINIMAL_EVENT);
  });

  it('passes fields on untouched that the storage normalizes itself', () => {
    expect(parseEventInput(UNNORMALIZED_EVENT)).toEqual(UNNORMALIZED_EVENT);
  });

  it.each([
    { date: 'zzz' },
    { date: '2026-02-30' },
    { date: 'NaN-NaN-NaN' },
    { date: undefined },
    { occurrenceDate: '16.09.2026' },
    { time: 900 },
    { time: '09:00:00.000' },
    { id: 42 },
    { id: TOO_LONG_ID }
  ])('rejects the event field %j', (field) => {
    expect(() => parseEventInput({ ...MINIMAL_EVENT, ...field })).toThrow();
  });

  it.each([null, 'event', [MINIMAL_EVENT]])('rejects the event %j that is not an object', (input) => {
    expect(() => parseEventInput(input)).toThrow();
  });

  it('accepts a range from the earliest possible date', () => {
    expect(DATE_RANGE_SCHEMA.parse(OPEN_RANGE)).toEqual(OPEN_RANGE);
  });

  it.each([{ from: START_DATE, to: 'zzz' }, { from: START_DATE }, { from: 42, to: START_DATE }])('rejects the date range %j', (range) => {
    expect(DATE_RANGE_SCHEMA.safeParse(range).success).toBe(false);
  });

  it('accepts an occurrence reference and rejects one without a calendar date', () => {
    expect(OCCURRENCE_REF_SCHEMA.safeParse({ id: 'event-42', occurrenceDate: START_DATE }).success).toBe(true);
    expect(OCCURRENCE_REF_SCHEMA.safeParse({ id: 'event-42', occurrenceDate: '2026-13-01' }).success).toBe(false);
  });

  it('rejects event ids that are too long or not a string', () => {
    expect(EVENT_ID_SCHEMA.safeParse(TOO_LONG_ID).success).toBe(false);
    expect(EVENT_ID_SCHEMA.safeParse(42).success).toBe(false);
  });
});
