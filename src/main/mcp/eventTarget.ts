import type { CalendarEvent } from '@shared/calendarEvent';
import type { SeriesScope } from '@shared/seriesScope';

export interface EventTarget {
  event: CalendarEvent;
  scope: SeriesScope;
  occurrenceDate: string | null;
}
