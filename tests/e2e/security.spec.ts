import path from 'node:path';
import { expect, test } from './support/calendarFixture';
import { PROJECT_ROOT } from './support/coveragePaths';

const FOREIGN_URL = 'https://example.com/';
const RENDERER_ENTRY = /renderer\/index\.html$/;
const MALFORMED_RANGE = { from: '2026-09-01', to: 'zzz' };
const UNBOUNDED_REMINDER_EVENT = { title: 'Endlos', date: '2026-09-16', time: '09:00', reminderMinutes: 9e15 };
const REJECTED = 'rejected';
const ACCEPTED = 'accepted';
const NAVIGATION_SETTLE_MS = 500;
const PRELOAD_PATH = path.join(PROJECT_ROOT, 'out', 'main', 'preload.js');
const BLANK_PAGE = 'about:blank';
const SETTINGS_REQUEST = "window.calendarApi.getSettings().then(() => 'accepted', () => 'rejected')";
const MONTH_NAME_SELECTOR = '#monthName';
const DAILY_SERIES = { title: 'Täglich', date: '2031-05-14', time: '09:00', recurrence: { frequency: 'daily', interval: 1, until: null } } as const;
const RANGE_BEYOND_STEP_LIMIT = { from: '9999-12-01', to: '9999-12-31' };

test('keeps the window on the calendar page when the page tries to navigate away', async ({ calendar }) => {
  const { page } = calendar;

  await page.evaluate((url) => {
    window.location.href = url;
  }, FOREIGN_URL);
  await page.waitForTimeout(NAVIGATION_SETTLE_MS);

  expect(page.url()).toMatch(RENDERER_ENTRY);
  expect(await page.evaluate((url) => window.open(url) === null, FOREIGN_URL)).toBe(true);
});

test('rejects requests the storage cannot normalize and defuses the ones it can', async ({ calendar }) => {
  const { page } = calendar;

  const range = await page.evaluate(
    ([malformed, rejected, accepted]) => window.calendarApi.getEvents(malformed as never).then(() => accepted, () => rejected),
    [MALFORMED_RANGE, REJECTED, ACCEPTED] as const
  );
  const saved = await page.evaluate((event) => window.calendarApi.saveEvent(event), UNBOUNDED_REMINDER_EVENT);

  expect(range).toBe(REJECTED);
  expect(saved.reminderMinutes).toBeNull();
});

test('lets the calendar page reload itself', async ({ calendar }) => {
  const { page } = calendar;

  await page.evaluate(() => window.location.reload());
  await page.waitForLoadState('domcontentloaded');

  expect(page.url()).toMatch(RENDERER_ENTRY);
  await expect(page.locator(MONTH_NAME_SELECTOR)).not.toBeEmpty();
});

test('rejects requests from a window that is not the main window', async ({ calendar }) => {
  const answer = await calendar.app.evaluate(
    async ({ BrowserWindow }, [preload, url, request]) => {
      const foreign = new BrowserWindow({ show: false, webPreferences: { preload, contextIsolation: true, sandbox: true } });
      await foreign.loadURL(url);
      const result: string = await foreign.webContents.executeJavaScript(request);
      foreign.destroy();
      return result;
    },
    [PRELOAD_PATH, BLANK_PAGE, SETTINGS_REQUEST] as const
  );

  expect(answer).toBe(REJECTED);
});

test('stops expanding an endless series at the step limit', async ({ calendar }) => {
  const { page } = calendar;
  await page.evaluate((series) => window.calendarApi.saveEvent(series), DAILY_SERIES);

  const events = await page.evaluate((range) => window.calendarApi.getEvents(range), RANGE_BEYOND_STEP_LIMIT);

  expect(events).toEqual([]);
});
