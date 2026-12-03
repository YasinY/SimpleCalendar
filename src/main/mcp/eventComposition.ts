import { CalendarToolError } from './CalendarToolError';
import { TOOL_ERRORS } from './mcpConstants';
import { ALL_DAY_TIME } from '@shared/allDayTime';
import { daysBetween, shiftIsoDate } from '@shared/isoDate';
import type { EventChanges } from './eventChanges';
import type { EventInput } from '@shared/eventInput';

type EventBase = Omit<EventInput, 'id' | 'occurrenceDate' | 'time'> & { time?: string };

const NEW_EVENT_DEFAULTS = {
  endDate: null,
  endTime: null,
  allDay: false,
  notes: '',
  color: null,
  reminderMinutes: null,
  recurrence: null
} as const;

function withoutUndefined(changes: EventChanges): EventChanges {
  return Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
}

function keepDuration(base: EventBase, changes: EventChanges): EventChanges {
  if (changes.date === undefined || changes.endDate !== undefined || !base.endDate) return changes;
  return { ...changes, endDate: shiftIsoDate(base.endDate, daysBetween(base.date, changes.date)) };
}

function resolveTimes(base: EventBase, changes: EventChanges, allDay: boolean): Pick<EventInput, 'time' | 'endTime'> {
  if (allDay) return { time: ALL_DAY_TIME, endTime: null };
  const time = base.allDay ? changes.time : (changes.time ?? base.time);
  if (time === undefined) throw new CalendarToolError(TOOL_ERRORS.TIME_REQUIRED);
  return { time, endTime: changes.endTime === undefined ? (base.endTime ?? null) : changes.endTime };
}

function assertConsistent({ title, date, endDate, time, endTime, recurrence }: EventInput): void {
  if (title.trim().length === 0) throw new CalendarToolError(TOOL_ERRORS.TITLE_REQUIRED);
  if (endDate && endDate < date) throw new CalendarToolError(TOOL_ERRORS.END_DATE_BEFORE_START);
  const endsOnStartDay = !endDate || endDate === date;
  if (endTime && endsOnStartDay && endTime <= time) throw new CalendarToolError(TOOL_ERRORS.END_TIME_NOT_AFTER_START);
  if (recurrence?.until && recurrence.until < date) throw new CalendarToolError(TOOL_ERRORS.UNTIL_BEFORE_START);
}

export function composeEventInput(base: EventBase, requestedChanges: EventChanges): EventInput {
  const changes = keepDuration(base, withoutUndefined(requestedChanges));
  const merged = { ...base, ...changes };
  const input: EventInput = { ...merged, ...resolveTimes(base, changes, merged.allDay === true) };
  assertConsistent(input);
  return input;
}

export function composeNewEventInput(title: string, date: string, changes: EventChanges): EventInput {
  return composeEventInput({ ...NEW_EVENT_DEFAULTS, title, date }, changes);
}
