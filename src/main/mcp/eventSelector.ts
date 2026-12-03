import type { SeriesScope } from '@shared/seriesScope';

export interface EventSelector {
  id: string;
  occurrenceDate?: string;
  scope?: SeriesScope;
}
