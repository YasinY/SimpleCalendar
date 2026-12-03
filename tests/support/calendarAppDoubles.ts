import { vi, type Mock } from 'vitest';
import type { CalendarAppFactories } from '@renderer/calendarAppFactories';
import type { CalendarElements } from '@renderer/calendarElements';
import type { DayChangeHandlers } from '@renderer/date/dayChangeHandlers';
import type { DayChangeNotifier } from '@renderer/date/dayChangeNotifier';
import type { EventDialogHandlers } from '@renderer/dialogs/eventDialogHandlers';
import type { EventEditor } from '@renderer/dialogs/eventEditor';
import type { ScopeChooser } from '@renderer/dialogs/scopeChooser';
import type { SettingsDialogHandlers } from '@renderer/dialogs/settingsDialogHandlers';
import type { SettingsEditor } from '@renderer/dialogs/settingsEditor';
import type { MonthRenderer } from '@renderer/views/monthRenderer';
import type { MonthViewHandlers } from '@renderer/views/monthViewHandlers';
import type { TimeGridHandlers } from '@renderer/views/timeGridHandlers';
import type { TimeGridRenderer } from '@renderer/views/timeGridRenderer';
import type { WeatherPresenter } from '@renderer/weather/weatherPresenter';
import type { CalendarApi } from '@shared/calendarApi';
import type { CalendarEvent } from '@shared/calendarEvent';
import type { McpStatus } from '@shared/mcpStatus';
import type { Settings } from '@shared/settings';
import type { ViewMode } from '@shared/viewMode';
import { createCalendarEvent } from './calendarEventFactory';

const ELEMENT_TAGS = { CONTAINER: 'div', LABEL: 'span', BUTTON: 'button' } as const;
const FACTORY_NOT_CALLED = 'factory was not called';
const VIEW_MODE_ORDER: ViewMode[] = ['month', 'week', 'day'];
const DEFAULT_SCOPE = 'series';
export const FAKE_APP_VERSION = '1.2.3';
export const FAKE_MCP_STATUS: McpStatus = { state: 'running', url: 'http://127.0.0.1:47821/mcp', token: 'fake-token' };

type MockedMethods<T> = { [Key in keyof T]: T[Key] extends (...args: infer Args) => infer Result ? Mock<(...args: Args) => Result> : T[Key] };

export type CalendarApiMock = MockedMethods<CalendarApi>;

export type MonthViewDouble = MockedMethods<MonthRenderer>;
export type TimeGridViewDouble = MockedMethods<TimeGridRenderer>;
export type EventDialogDouble = MockedMethods<EventEditor>;
export type SettingsDialogDouble = MockedMethods<SettingsEditor>;
export type ScopePromptDouble = MockedMethods<ScopeChooser>;
export type WeatherDouble = MockedMethods<WeatherPresenter>;
export type DayChangeWatcherDouble = MockedMethods<DayChangeNotifier>;

export interface CalendarAppDoubles {
  factories: CalendarAppFactories;
  monthView: MonthViewDouble;
  timeGridView: TimeGridViewDouble;
  eventDialog: EventDialogDouble;
  settingsDialog: SettingsDialogDouble;
  scopePrompt: ScopePromptDouble;
  weather: WeatherDouble;
  dayChangeWatcher: DayChangeWatcherDouble;
  monthHandlers(): MonthViewHandlers;
  timeGridHandlers(): TimeGridHandlers;
  eventDialogHandlers(): EventDialogHandlers;
  settingsHandlers(): SettingsDialogHandlers;
  dayChangeHandlers(): DayChangeHandlers;
}

function requireCaptured<T>(value: T | undefined): T {
  if (value === undefined) throw new Error(FACTORY_NOT_CALLED);
  return value;
}

function createButton(): HTMLButtonElement {
  return document.createElement(ELEMENT_TAGS.BUTTON);
}

function createViewButton(viewMode: ViewMode): HTMLButtonElement {
  const button = createButton();
  button.dataset.viewMode = viewMode;
  return button;
}

export function createCalendarElements(): CalendarElements {
  const calendar = document.createElement(ELEMENT_TAGS.CONTAINER);
  document.body.replaceChildren(calendar);
  return {
    calendar,
    monthName: document.createElement(ELEMENT_TAGS.LABEL),
    yearLabel: document.createElement(ELEMENT_TAGS.LABEL),
    previous: createButton(),
    next: createButton(),
    today: createButton(),
    settingsButton: createButton(),
    viewButtons: VIEW_MODE_ORDER.map(createViewButton)
  };
}

export function createCalendarApiMock(settings: Settings, events: CalendarEvent[]): CalendarApiMock {
  return {
    getEvents: vi.fn<CalendarApi['getEvents']>(async () => events),
    saveEvent: vi.fn<CalendarApi['saveEvent']>(async () => createCalendarEvent()),
    saveOccurrence: vi.fn<CalendarApi['saveOccurrence']>(async () => createCalendarEvent()),
    deleteEvent: vi.fn<CalendarApi['deleteEvent']>(async () => true),
    deleteOccurrence: vi.fn<CalendarApi['deleteOccurrence']>(async () => true),
    getSettings: vi.fn<CalendarApi['getSettings']>(async () => settings),
    updateSettings: vi.fn<CalendarApi['updateSettings']>(async (patch) => ({ ...settings, ...patch })),
    getAppVersion: vi.fn<CalendarApi['getAppVersion']>(async () => FAKE_APP_VERSION),
    getMcpStatus: vi.fn<CalendarApi['getMcpStatus']>(async () => FAKE_MCP_STATUS),
    onEventsChanged: vi.fn<CalendarApi['onEventsChanged']>(),
    minimizeWindow: vi.fn<CalendarApi['minimizeWindow']>(),
    toggleMaximizeWindow: vi.fn<CalendarApi['toggleMaximizeWindow']>(),
    hideWindow: vi.fn<CalendarApi['hideWindow']>()
  };
}

export function createCalendarAppDoubles(): CalendarAppDoubles {
  let monthHandlers: MonthViewHandlers | undefined;
  let timeGridHandlers: TimeGridHandlers | undefined;
  let eventDialogHandlers: EventDialogHandlers | undefined;
  let settingsHandlers: SettingsDialogHandlers | undefined;
  let dayChangeHandlers: DayChangeHandlers | undefined;

  const monthView: MonthViewDouble = { element: document.createElement(ELEMENT_TAGS.CONTAINER), render: vi.fn() };
  const timeGridView: TimeGridViewDouble = { element: document.createElement(ELEMENT_TAGS.CONTAINER), start: vi.fn(), render: vi.fn() };
  const eventDialog: EventDialogDouble = { openForDate: vi.fn(), openForEvent: vi.fn(), close: vi.fn() };
  const settingsDialog: SettingsDialogDouble = { open: vi.fn(), close: vi.fn(), showVersion: vi.fn(), showMcpStatus: vi.fn() };
  const scopePrompt: ScopePromptDouble = { choose: vi.fn(async () => DEFAULT_SCOPE) };
  const weather: WeatherDouble = { start: vi.fn(), configure: vi.fn(async () => {}) };
  const dayChangeWatcher: DayChangeWatcherDouble = { start: vi.fn() };

  const factories: CalendarAppFactories = {
    createMonthView: (handlers) => {
      monthHandlers = handlers;
      return monthView;
    },
    createTimeGridView: (handlers) => {
      timeGridHandlers = handlers;
      return timeGridView;
    },
    createEventDialog: (handlers) => {
      eventDialogHandlers = handlers;
      return eventDialog;
    },
    createSettingsDialog: (handlers) => {
      settingsHandlers = handlers;
      return settingsDialog;
    },
    createScopePrompt: () => scopePrompt,
    createWeatherBadge: () => weather,
    createDayChangeWatcher: (handlers) => {
      dayChangeHandlers = handlers;
      return dayChangeWatcher;
    }
  };

  return {
    factories,
    monthView,
    timeGridView,
    eventDialog,
    settingsDialog,
    scopePrompt,
    weather,
    dayChangeWatcher,
    monthHandlers: () => requireCaptured(monthHandlers),
    timeGridHandlers: () => requireCaptured(timeGridHandlers),
    eventDialogHandlers: () => requireCaptured(eventDialogHandlers),
    settingsHandlers: () => requireCaptured(settingsHandlers),
    dayChangeHandlers: () => requireCaptured(dayChangeHandlers)
  };
}
