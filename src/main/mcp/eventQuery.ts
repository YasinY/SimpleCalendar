import type { DateRange } from '@shared/dateRange';

export interface EventQuery extends DateRange {
  query?: string;
}
