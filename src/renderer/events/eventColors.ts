import { EVENT_COLOR_IDS, type EventColorId } from '@shared/eventColorIds';

export interface EventColor {
  id: string;
  label: string;
}

const EVENT_COLOR_LABELS: Record<EventColorId, string> = {
  blue: 'Blau',
  red: 'Rot',
  orange: 'Orange',
  yellow: 'Gelb',
  green: 'Grün',
  teal: 'Türkis',
  purple: 'Lila',
  gray: 'Grau'
};

export const EVENT_COLORS: EventColor[] = EVENT_COLOR_IDS.map((id) => ({ id, label: EVENT_COLOR_LABELS[id] }));

export const DEFAULT_EVENT_COLOR = EVENT_COLORS[0].id;

const KNOWN_COLOR_IDS = new Set(EVENT_COLORS.map((color) => color.id));

export function resolveEventColor(colorId: string | null | undefined): string {
  return colorId !== null && colorId !== undefined && KNOWN_COLOR_IDS.has(colorId) ? colorId : DEFAULT_EVENT_COLOR;
}
