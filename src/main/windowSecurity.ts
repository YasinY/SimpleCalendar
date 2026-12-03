import type { WebContents } from 'electron';

const WILL_NAVIGATE_EVENT = 'will-navigate';
const DENIED_WINDOW_OPEN = { action: 'deny' } as const;

export function lockNavigation(webContents: Pick<WebContents, 'on' | 'setWindowOpenHandler' | 'getURL'>): void {
  webContents.on(WILL_NAVIGATE_EVENT, (navigation) => {
    if (navigation.url === webContents.getURL()) return;
    navigation.preventDefault();
  });
  webContents.setWindowOpenHandler(() => DENIED_WINDOW_OPEN);
}
