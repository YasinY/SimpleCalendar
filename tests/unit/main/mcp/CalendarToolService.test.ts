import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarToolError } from '@main/mcp/CalendarToolError';
import { CalendarToolService } from '@main/mcp/CalendarToolService';
import { TOOL_ERRORS } from '@main/mcp/mcpConstants';
import type { EventToolStore } from '@main/mcp/eventToolStore';
import type { CalendarEvent } from '@shared/calendarEvent';
import type { EventInput } from '@shared/eventInput';
import { createCalendarEvent } from '@tests/support/calendarEventFactory';

const SEPTEMBER = { from: '2026-09-01', to: '2026-09-30' };
const SINGLE_ID = 'single';
const SERIES_ID = 'series';
const UNKNOWN_ID = 'unknown';
const SERIES_START = '2026-09-01';
const OCCURRENCE_DATE = '2026-09-08';
const MISSING_OCCURRENCE_DATE = '2026-09-09';
const MOVED_DATE = '2026-09-10';
const WEEKLY = { frequency: 'weekly', interval: 1, until: null } as const;
const SINGLE_EVENT = createCalendarEvent({ id: SINGLE_ID, date: '2026-09-16', title: 'Zahnarzt', notes: 'Praxis Müller' });
const SERIES_EVENT = createCalendarEvent({ id: SERIES_ID, date: SERIES_START, title: 'Standup', recurrence: WEEKLY });
const SERIES_OCCURRENCE = { ...SERIES_EVENT, date: OCCURRENCE_DATE };
const OTHER_EVENT_ON_OCCURRENCE_DATE = createCalendarEvent({ id: 'other', date: OCCURRENCE_DATE });
const SAVED_EVENT = createCalendarEvent({ id: 'saved' });

function createStoreStub() {
  return {
    getBetween: vi.fn<EventToolStore['getBetween']>(() => [SINGLE_EVENT, SERIES_OCCURRENCE]),
    findById: vi.fn<EventToolStore['findById']>((id) => [SINGLE_EVENT, SERIES_EVENT].find((event) => event.id === id)),
    save: vi.fn<EventToolStore['save']>(() => SAVED_EVENT),
    saveOccurrence: vi.fn<EventToolStore['saveOccurrence']>(() => SAVED_EVENT),
    delete: vi.fn<EventToolStore['delete']>(() => true),
    deleteOccurrence: vi.fn<EventToolStore['deleteOccurrence']>(() => true)
  };
}

let store: ReturnType<typeof createStoreStub>;
let onChange: ReturnType<typeof vi.fn<() => void>>;
let service: CalendarToolService;

function expectToolError(operation: () => unknown, message: string): void {
  expect(operation).toThrow(new CalendarToolError(message));
  expect(onChange).not.toHaveBeenCalled();
}

function savedInput(save: { mock: { lastCall?: [EventInput] } }): EventInput | undefined {
  return save.mock.lastCall?.[0];
}

beforeEach(() => {
  store = createStoreStub();
  onChange = vi.fn<() => void>();
  service = new CalendarToolService(store, onChange);
});

describe('CalendarToolService list', () => {
  it('lists the occurrences of the requested range', () => {
    expect(service.list(SEPTEMBER)).toEqual([SINGLE_EVENT, SERIES_OCCURRENCE]);
    expect(store.getBetween).toHaveBeenCalledExactlyOnceWith(SEPTEMBER);
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(['ZAHN', 'müller'])('filters by the query %s in title and notes regardless of case', (query) => {
    expect(service.list({ ...SEPTEMBER, query })).toEqual([SINGLE_EVENT]);
  });

  it('accepts a range of a whole leap year and a single day', () => {
    expect(() => service.list({ from: '2028-01-01', to: '2028-12-31' })).not.toThrow();
    expect(() => service.list({ from: SERIES_START, to: SERIES_START })).not.toThrow();
  });

  it('refuses a reversed range', () => {
    expectToolError(() => service.list({ from: SEPTEMBER.to, to: SEPTEMBER.from }), TOOL_ERRORS.RANGE_REVERSED);
  });

  it('refuses a range of more than 366 days', () => {
    expectToolError(() => service.list({ from: '2026-01-01', to: '2027-01-03' }), TOOL_ERRORS.RANGE_TOO_LARGE);
    expect(store.getBetween).not.toHaveBeenCalled();
  });
});

describe('CalendarToolService create', () => {
  it('saves the composed event and reports the change', () => {
    const created = service.create({ title: 'Kino', date: '2026-09-20', time: '20:00' });

    expect(created).toBe(SAVED_EVENT);
    expect(savedInput(store.save)).toMatchObject({ title: 'Kino', date: '2026-09-20', time: '20:00', allDay: false, recurrence: null });
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('does not save or report an invalid event', () => {
    expectToolError(() => service.create({ title: 'Kino', date: '2026-09-20' }), TOOL_ERRORS.TIME_REQUIRED);
    expect(store.save).not.toHaveBeenCalled();
  });
});

describe('CalendarToolService update', () => {
  it('merges the changes into a single event and saves it under its id', () => {
    const updated = service.update({ id: SINGLE_ID }, { title: 'Kontrolle' });

    expect(updated).toBe(SAVED_EVENT);
    expect(savedInput(store.save)).toMatchObject({ ...SINGLE_EVENT, title: 'Kontrolle', occurrenceDate: null });
    expect(store.saveOccurrence).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('ignores scope and occurrence date for a single event', () => {
    service.update({ id: SINGLE_ID, scope: 'occurrence', occurrenceDate: MISSING_OCCURRENCE_DATE }, { title: 'Kontrolle' });

    expect(savedInput(store.save)).toMatchObject({ id: SINGLE_ID, occurrenceDate: null });
    expect(store.getBetween).not.toHaveBeenCalled();
  });

  it('refuses an unknown id', () => {
    expectToolError(() => service.update({ id: UNKNOWN_ID }, { title: 'Kontrolle' }), TOOL_ERRORS.EVENT_NOT_FOUND);
  });

  it('refuses a recurring event without a scope', () => {
    expectToolError(() => service.update({ id: SERIES_ID }, { title: 'Daily' }), TOOL_ERRORS.SCOPE_REQUIRED);
  });

  it('refuses the occurrence scope without an occurrence date', () => {
    expectToolError(() => service.update({ id: SERIES_ID, scope: 'occurrence' }, { title: 'Daily' }), TOOL_ERRORS.OCCURRENCE_DATE_REQUIRED);
  });

  it('refuses an occurrence date on which the series does not occur', () => {
    store.getBetween.mockReturnValue([OTHER_EVENT_ON_OCCURRENCE_DATE, { ...SERIES_OCCURRENCE, date: SERIES_START }]);

    expectToolError(() => service.update({ id: SERIES_ID, scope: 'occurrence', occurrenceDate: MISSING_OCCURRENCE_DATE }, {}), TOOL_ERRORS.OCCURRENCE_NOT_FOUND);
    expect(store.getBetween).toHaveBeenCalledExactlyOnceWith({ from: MISSING_OCCURRENCE_DATE, to: MISSING_OCCURRENCE_DATE });
  });

  it('detaches a changed occurrence from its series', () => {
    service.update({ id: SERIES_ID, scope: 'occurrence', occurrenceDate: OCCURRENCE_DATE }, { date: MOVED_DATE, recurrence: WEEKLY });

    expect(savedInput(store.saveOccurrence)).toMatchObject({ id: SERIES_ID, occurrenceDate: OCCURRENCE_DATE, date: MOVED_DATE, title: SERIES_EVENT.title, recurrence: null });
    expect(store.save).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('changes the whole series from its start when no occurrence date is passed', () => {
    service.update({ id: SERIES_ID, scope: 'series' }, { title: 'Daily' });

    expect(savedInput(store.save)).toMatchObject({ id: SERIES_ID, occurrenceDate: null, date: SERIES_START, title: 'Daily', recurrence: WEEKLY });
  });

  it('shifts the whole series relative to the addressed occurrence', () => {
    service.update({ id: SERIES_ID, scope: 'series', occurrenceDate: OCCURRENCE_DATE }, { date: MOVED_DATE });

    expect(savedInput(store.save)).toMatchObject({ id: SERIES_ID, occurrenceDate: OCCURRENCE_DATE, date: MOVED_DATE, recurrence: WEEKLY });
  });
});

describe('CalendarToolService remove', () => {
  it('deletes a single event and returns it', () => {
    expect(service.remove({ id: SINGLE_ID })).toBe(SINGLE_EVENT);
    expect(store.delete).toHaveBeenCalledExactlyOnceWith(SINGLE_ID);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('deletes only the addressed occurrence of a series', () => {
    const removed: CalendarEvent = service.remove({ id: SERIES_ID, scope: 'occurrence', occurrenceDate: OCCURRENCE_DATE });

    expect(removed).toEqual(SERIES_OCCURRENCE);
    expect(store.deleteOccurrence).toHaveBeenCalledExactlyOnceWith({ id: SERIES_ID, occurrenceDate: OCCURRENCE_DATE });
    expect(store.delete).not.toHaveBeenCalled();
  });

  it.each([undefined, OCCURRENCE_DATE])('deletes the whole series for the series scope with occurrence date %s', (occurrenceDate) => {
    service.remove({ id: SERIES_ID, scope: 'series', occurrenceDate });

    expect(store.delete).toHaveBeenCalledExactlyOnceWith(SERIES_ID);
    expect(store.deleteOccurrence).not.toHaveBeenCalled();
  });

  it('refuses to delete a recurring event without a scope', () => {
    expectToolError(() => service.remove({ id: SERIES_ID }), TOOL_ERRORS.SCOPE_REQUIRED);
    expect(store.delete).not.toHaveBeenCalled();
  });

  it('refuses an unknown id', () => {
    expectToolError(() => service.remove({ id: UNKNOWN_ID }), TOOL_ERRORS.EVENT_NOT_FOUND);
  });
});
