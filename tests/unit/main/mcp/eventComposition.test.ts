import { describe, expect, it } from 'vitest';
import { CalendarToolError } from '@main/mcp/CalendarToolError';
import { composeEventInput, composeNewEventInput } from '@main/mcp/eventComposition';
import { TOOL_ERRORS } from '@main/mcp/mcpConstants';
import { createCalendarEvent } from '@tests/support/calendarEventFactory';

const TITLE = 'Zahnarzt';
const DATE = '2026-09-16';
const NEXT_DAY = '2026-09-17';
const PREVIOUS_DAY = '2026-09-15';
const TIME = '09:00';
const END_TIME = '10:00';
const ALL_DAY_TIME = '00:00';
const TIMED_EVENT = createCalendarEvent({ title: TITLE, date: DATE, time: TIME, endTime: END_TIME, notes: 'Praxis', color: 'red', reminderMinutes: 15 });
const MULTI_DAY_EVENT = createCalendarEvent({ date: DATE, endDate: '2026-09-18' });
const ALL_DAY_EVENT = createCalendarEvent({ date: DATE, time: ALL_DAY_TIME, allDay: true });
const WEEKLY_UNTIL_NEXT_DAY = { frequency: 'weekly', interval: 1, until: NEXT_DAY } as const;

function expectToolError(compose: () => unknown, message: string): void {
  expect(compose).toThrow(new CalendarToolError(message));
}

describe('composeNewEventInput', () => {
  it('fills every optional field of a new timed event with its default', () => {
    expect(composeNewEventInput(TITLE, DATE, { time: TIME })).toEqual({
      title: TITLE,
      date: DATE,
      time: TIME,
      endDate: null,
      endTime: null,
      allDay: false,
      notes: '',
      color: null,
      reminderMinutes: null,
      recurrence: null
    });
  });

  it('stores an all-day event at midnight without an end time', () => {
    expect(composeNewEventInput(TITLE, DATE, { allDay: true, time: TIME, endTime: END_TIME })).toMatchObject({ allDay: true, time: ALL_DAY_TIME, endTime: null });
  });

  it('refuses a timed event without a start time', () => {
    expectToolError(() => composeNewEventInput(TITLE, DATE, {}), TOOL_ERRORS.TIME_REQUIRED);
  });

  it('refuses a blank title', () => {
    expectToolError(() => composeNewEventInput('   ', DATE, { time: TIME }), TOOL_ERRORS.TITLE_REQUIRED);
  });

  it('refuses an end date before the start date', () => {
    expectToolError(() => composeNewEventInput(TITLE, DATE, { time: TIME, endDate: PREVIOUS_DAY }), TOOL_ERRORS.END_DATE_BEFORE_START);
  });

  it.each([{ endTime: TIME }, { endTime: '08:00' }, { endTime: '08:00', endDate: DATE }])('refuses the same-day end $endTime that is not after the start', (changes) => {
    expectToolError(() => composeNewEventInput(TITLE, DATE, { time: TIME, ...changes }), TOOL_ERRORS.END_TIME_NOT_AFTER_START);
  });

  it('allows an earlier end time on a later day', () => {
    expect(composeNewEventInput(TITLE, DATE, { time: TIME, endDate: NEXT_DAY, endTime: '08:00' })).toMatchObject({ endDate: NEXT_DAY, endTime: '08:00' });
  });

  it('refuses a recurrence that ends before it starts', () => {
    const recurrence = { ...WEEKLY_UNTIL_NEXT_DAY, until: PREVIOUS_DAY };

    expectToolError(() => composeNewEventInput(TITLE, DATE, { time: TIME, recurrence }), TOOL_ERRORS.UNTIL_BEFORE_START);
  });

  it('accepts a recurrence that ends on or after its start', () => {
    expect(composeNewEventInput(TITLE, DATE, { time: TIME, recurrence: WEEKLY_UNTIL_NEXT_DAY }).recurrence).toEqual(WEEKLY_UNTIL_NEXT_DAY);
  });
});

describe('composeEventInput', () => {
  it('changes only the passed fields and ignores undefined ones', () => {
    expect(composeEventInput(TIMED_EVENT, { title: 'Kontrolle', notes: undefined })).toEqual({ ...TIMED_EVENT, title: 'Kontrolle' });
  });

  it('clears optional fields that are passed as null', () => {
    expect(composeEventInput(TIMED_EVENT, { endTime: null, color: null, reminderMinutes: null })).toMatchObject({ endTime: null, color: null, reminderMinutes: null });
  });

  it('keeps the duration of a multi-day event that moves to another day', () => {
    expect(composeEventInput(MULTI_DAY_EVENT, { date: NEXT_DAY })).toMatchObject({ date: NEXT_DAY, endDate: '2026-09-19' });
  });

  it('uses an explicitly passed end date instead of the shifted one', () => {
    expect(composeEventInput(MULTI_DAY_EVENT, { date: NEXT_DAY, endDate: null })).toMatchObject({ date: NEXT_DAY, endDate: null });
  });

  it('moves a single-day event without inventing an end date', () => {
    expect(composeEventInput(TIMED_EVENT, { date: NEXT_DAY })).toMatchObject({ date: NEXT_DAY, endDate: null });
  });

  it('turns a timed event into an all-day event', () => {
    expect(composeEventInput(TIMED_EVENT, { allDay: true })).toMatchObject({ allDay: true, time: ALL_DAY_TIME, endTime: null });
  });

  it('needs a start time to turn an all-day event into a timed one', () => {
    expectToolError(() => composeEventInput(ALL_DAY_EVENT, { allDay: false }), TOOL_ERRORS.TIME_REQUIRED);
    expect(composeEventInput(ALL_DAY_EVENT, { allDay: false, time: TIME })).toMatchObject({ allDay: false, time: TIME, endTime: null });
  });
});
