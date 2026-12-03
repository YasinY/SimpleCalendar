export const VIEW_MODES = ['month', 'week', 'day'] as const;

export type ViewMode = (typeof VIEW_MODES)[number];
