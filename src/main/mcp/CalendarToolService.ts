import { CalendarToolError } from './CalendarToolError';
import { composeEventInput, composeNewEventInput } from './eventComposition';
import { TOOL_ERRORS } from './mcpConstants';
import { MAX_EVENT_RANGE_DAYS } from '@main/validation/eventLimits';
import { daysBetween } from '@shared/isoDate';
import type { EventChanges } from './eventChanges';
import type { EventDraft } from './eventDraft';
import type { EventQuery } from './eventQuery';
import type { EventSelector } from './eventSelector';
import type { EventTarget } from './eventTarget';
import type { EventToolStore } from './eventToolStore';
import type { CalendarEvent } from '@shared/calendarEvent';
import type { SeriesScope } from '@shared/seriesScope';

const OCCURRENCE_SCOPE: SeriesScope = 'occurrence';
const SERIES_SCOPE: SeriesScope = 'series';
const SEARCHED_TEXT_SEPARATOR = ' ';

function matchesQuery({ title, notes }: CalendarEvent, query: string): boolean {
  return (title + SEARCHED_TEXT_SEPARATOR + notes).toLowerCase().includes(query.toLowerCase());
}

export class CalendarToolService {
  readonly #store: EventToolStore;
  readonly #onChange: () => void;

  constructor(store: EventToolStore, onChange: () => void) {
    this.#store = store;
    this.#onChange = onChange;
  }

  list({ from, to, query }: EventQuery): CalendarEvent[] {
    if (from > to) throw new CalendarToolError(TOOL_ERRORS.RANGE_REVERSED);
    if (daysBetween(from, to) > MAX_EVENT_RANGE_DAYS) throw new CalendarToolError(TOOL_ERRORS.RANGE_TOO_LARGE);
    const events = this.#store.getBetween({ from, to });
    return query ? events.filter((event) => matchesQuery(event, query)) : events;
  }

  create({ title, date, ...changes }: EventDraft): CalendarEvent {
    const created = this.#store.save(composeNewEventInput(title, date, changes));
    this.#onChange();
    return created;
  }

  update(selector: EventSelector, changes: EventChanges): CalendarEvent {
    const { event, scope, occurrenceDate } = this.#resolve(selector);
    const detaches = scope === OCCURRENCE_SCOPE;
    const base = detaches ? { ...event, recurrence: null } : event;
    const input = { ...composeEventInput(base, detaches ? { ...changes, recurrence: null } : changes), id: event.id, occurrenceDate };
    const saved = detaches ? this.#store.saveOccurrence(input) : this.#store.save(input);
    this.#onChange();
    return saved;
  }

  remove(selector: EventSelector): CalendarEvent {
    const { event, scope } = this.#resolve(selector);
    this.#delete(event, scope);
    this.#onChange();
    return event;
  }

  #delete({ id, date }: CalendarEvent, scope: SeriesScope): void {
    if (scope === OCCURRENCE_SCOPE) {
      this.#store.deleteOccurrence({ id, occurrenceDate: date });
      return;
    }
    this.#store.delete(id);
  }

  #resolve({ id, occurrenceDate, scope }: EventSelector): EventTarget {
    const event = this.#store.findById(id);
    if (!event) throw new CalendarToolError(TOOL_ERRORS.EVENT_NOT_FOUND);
    if (event.recurrence === null) return { event, scope: SERIES_SCOPE, occurrenceDate: null };
    if (scope === undefined) throw new CalendarToolError(TOOL_ERRORS.SCOPE_REQUIRED);
    if (occurrenceDate === undefined) return this.#resolveWholeSeries(event, scope);
    const occurrence = this.#store.getBetween({ from: occurrenceDate, to: occurrenceDate }).find((candidate) => candidate.id === id && candidate.date === occurrenceDate);
    if (!occurrence) throw new CalendarToolError(TOOL_ERRORS.OCCURRENCE_NOT_FOUND);
    return { event: occurrence, scope, occurrenceDate };
  }

  #resolveWholeSeries(event: CalendarEvent, scope: SeriesScope): EventTarget {
    if (scope === OCCURRENCE_SCOPE) throw new CalendarToolError(TOOL_ERRORS.OCCURRENCE_DATE_REQUIRED);
    return { event, scope: SERIES_SCOPE, occurrenceDate: null };
  }
}
