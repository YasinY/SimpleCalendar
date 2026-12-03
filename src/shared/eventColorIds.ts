export const EVENT_COLOR_IDS = ['blue', 'red', 'orange', 'yellow', 'green', 'teal', 'purple', 'gray'] as const;

export type EventColorId = (typeof EVENT_COLOR_IDS)[number];
