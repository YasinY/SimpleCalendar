import { readJsonFile, writeJsonFile } from './jsonFile';
import { pickValidSettings } from './settingsNormalization';
import type { Settings } from '@shared/settings';

const NO_CHANGES = 0;

export class SettingsStore {
  readonly #filePath: string;
  #settings: Settings;

  constructor(filePath: string, settings: Settings) {
    this.#filePath = filePath;
    this.#settings = settings;
  }

  static load(filePath: string, defaults: Settings): SettingsStore {
    const stored = readJsonFile<unknown>(filePath, {});
    return new SettingsStore(filePath, { ...defaults, ...pickValidSettings(stored) });
  }

  getAll(): Settings {
    return { ...this.#settings };
  }

  update(patch: unknown): Settings {
    const changes = pickValidSettings(patch);
    if (Object.keys(changes).length === NO_CHANGES) return this.getAll();
    this.#settings = { ...this.#settings, ...changes };
    writeJsonFile(this.#filePath, this.#settings);
    return this.getAll();
  }
}
