export const REMINDER_MINUTES = [0, 5, 15, 30, 60, 1440] as const;

export type ReminderMinutes = (typeof REMINDER_MINUTES)[number];
