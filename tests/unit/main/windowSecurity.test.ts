import { describe, expect, it, vi } from 'vitest';
import { lockNavigation } from '@main/windowSecurity';

const WILL_NAVIGATE = 'will-navigate';
const FIRST_INDEX = 0;
const LOADED_URL = 'file:///app/out/renderer/index.html';
const DROPPED_FILE_URL = 'file:///C:/Users/someone/Downloads/page.html';

function createWebContents() {
  return { on: vi.fn(), setWindowOpenHandler: vi.fn(), getURL: vi.fn(() => LOADED_URL) };
}

function navigateTo(url: string) {
  const webContents = createWebContents();
  const navigation = { url, preventDefault: vi.fn() };
  lockNavigation(webContents as never);
  const [eventName, listener] = webContents.on.mock.calls[FIRST_INDEX];
  listener(navigation);
  return { eventName, navigation };
}

describe('lockNavigation', () => {
  it('prevents navigating away from the loaded page', () => {
    const { eventName, navigation } = navigateTo(DROPPED_FILE_URL);

    expect(eventName).toBe(WILL_NAVIGATE);
    expect(navigation.preventDefault).toHaveBeenCalledTimes(1);
  });

  it('lets the loaded page reload itself', () => {
    expect(navigateTo(LOADED_URL).navigation.preventDefault).not.toHaveBeenCalled();
  });

  it('denies opening new windows', () => {
    const webContents = createWebContents();
    lockNavigation(webContents as never);
    const [openHandler] = webContents.setWindowOpenHandler.mock.calls[FIRST_INDEX];

    expect(openHandler()).toEqual({ action: 'deny' });
  });
});
