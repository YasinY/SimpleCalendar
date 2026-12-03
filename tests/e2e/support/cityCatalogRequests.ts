import type { ElectronApplication } from '@playwright/test';

const CITY_CATALOG_URLS = ['file://*/*cities-*.js'];
const RELEASE_KEY = '__e2eReleaseCityCatalog';

type ReleaseGlobals = Record<string, () => void>;

export function failCityCatalog(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ session }, urls) => {
    session.defaultSession.webRequest.onBeforeRequest({ urls }, (_details, respond) => respond({ cancel: true }));
  }, CITY_CATALOG_URLS);
}

export async function holdCityCatalog(app: ElectronApplication): Promise<() => Promise<void>> {
  await app.evaluate(({ session }, { urls, releaseKey }) => {
    const released = new Promise<void>((resolve) => {
      (globalThis as unknown as ReleaseGlobals)[releaseKey] = resolve;
    });
    session.defaultSession.webRequest.onBeforeRequest({ urls }, (_details, respond) => void released.then(() => respond({})));
  }, { urls: CITY_CATALOG_URLS, releaseKey: RELEASE_KEY });
  return () => app.evaluate((_electron, releaseKey) => (globalThis as unknown as ReleaseGlobals)[releaseKey](), RELEASE_KEY);
}
