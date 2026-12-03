import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { SettingsDialog } from '@renderer/dialogs/SettingsDialog';
import { DiscardPrompt } from '@renderer/dialogs/DiscardPrompt';
import type { SettingsPatch } from '@renderer/dialogs/settingsPatch';
import { HIDDEN_ATTRIBUTE, MCP_STATE_LABELS, THEME_OPTIONS, THEMES, VIEW_MODES } from '@renderer/constants';
import { REGION_OPTIONS } from '@renderer/holidays/holidayConstants';
import type { SelectOption } from '@renderer/selectOption';
import type { McpStatus } from '@shared/mcpStatus';
import type { Settings } from '@shared/settings';
import type { WeatherLocation } from '@shared/weatherLocation';
import { mountIndexDocument, requireById } from '@tests/support/indexDocument';

const OVERLAY_ID = 'settingsOverlay';
const DISCARD_OVERLAY_ID = 'discardOverlay';
const REGION = 'HH';
const CITY = 'Hamburg';
const PADDED_CITY = '  ' + CITY + '  ';
const LOCATION: WeatherLocation = { city: CITY, name: CITY, latitude: 53.55, longitude: 9.99 };
const NO_CITIES = async () => [];
const APP_VERSION = '1.2.3';
const VERSION_TEXT = 'SimpleCalendar ' + APP_VERSION;

const SELECTORS = {
  FORM: '[data-settings-form]',
  REGION_SELECT: '[data-settings-region]',
  THEME_SELECT: '[data-settings-theme]',
  CITY_INPUT: '[data-settings-city]',
  AUTO_UPDATE_INPUT: '[data-settings-auto-update]',
  MCP_ENABLED_INPUT: '[data-settings-mcp-enabled]',
  MCP_STATE_LABEL: '[data-settings-mcp-state]',
  MCP_URL_LABEL: '[data-settings-mcp-url]',
  MCP_TOKEN_LABEL: '[data-settings-mcp-token]',
  VERSION_LABEL: '[data-settings-version]',
  CANCEL_BUTTON: '[data-settings-cancel]'
} as const;

const SETTINGS: Settings = {
  holidayRegion: REGION,
  theme: THEMES.DARK,
  weatherCity: CITY,
  weatherLocation: null,
  viewMode: VIEW_MODES.MONTH,
  autoUpdate: false,
  mcpEnabled: true
};
const MCP_STATUS: McpStatus = { state: 'failed', url: 'http://127.0.0.1:47821/mcp', token: 'secret-token' };
const ESCAPE_KEY = 'Escape';

interface DialogFixture {
  dialog: SettingsDialog;
  overlay: HTMLElement;
  form: HTMLFormElement;
  regionSelect: HTMLSelectElement;
  themeSelect: HTMLSelectElement;
  cityInput: HTMLInputElement;
  autoUpdateInput: HTMLInputElement;
  mcpEnabledInput: HTMLInputElement;
  onSave: Mock<(patch: SettingsPatch) => void>;
}

function query<T extends Element>(root: HTMLElement, selector: string): T {
  return root.querySelector(selector) as T;
}

function createFixture(): DialogFixture {
  const overlay = requireById(OVERLAY_ID);
  const onSave = vi.fn<(patch: SettingsPatch) => void>();
  const dialog = new SettingsDialog(overlay, { onSave }, new DiscardPrompt(requireById(DISCARD_OVERLAY_ID)), { loadCities: NO_CITIES });
  return {
    dialog,
    overlay,
    form: query(overlay, SELECTORS.FORM),
    regionSelect: query(overlay, SELECTORS.REGION_SELECT),
    themeSelect: query(overlay, SELECTORS.THEME_SELECT),
    cityInput: query(overlay, SELECTORS.CITY_INPUT),
    autoUpdateInput: query(overlay, SELECTORS.AUTO_UPDATE_INPUT),
    mcpEnabledInput: query(overlay, SELECTORS.MCP_ENABLED_INPUT),
    onSave
  };
}

function optionValues(select: HTMLSelectElement): string[] {
  return Array.from(select.options, (option) => option.value);
}

function toValues(options: SelectOption[]): string[] {
  return options.map(({ value }) => value);
}

describe('SettingsDialog', () => {
  beforeEach(() => {
    mountIndexDocument();
  });

  it('fills the region and theme selects on construction', () => {
    const { regionSelect, themeSelect } = createFixture();

    expect(optionValues(regionSelect)).toEqual(toValues(REGION_OPTIONS));
    expect(optionValues(themeSelect)).toEqual(toValues(THEME_OPTIONS));
  });

  it('opens with the fields filled from the settings and focuses the city', () => {
    const { dialog, overlay, regionSelect, themeSelect, cityInput, autoUpdateInput, mcpEnabledInput } = createFixture();
    autoUpdateInput.checked = true;

    dialog.open(SETTINGS);

    expect(overlay.hasAttribute(HIDDEN_ATTRIBUTE)).toBe(false);
    expect(regionSelect.value).toBe(REGION);
    expect(themeSelect.value).toBe(THEMES.DARK);
    expect(cityInput.value).toBe(CITY);
    expect(autoUpdateInput.checked).toBe(false);
    expect(mcpEnabledInput.checked).toBe(true);
    expect(document.activeElement).toBe(cityInput);
  });

  it('saves the selected values with a trimmed city on submit', () => {
    const { dialog, form, cityInput, autoUpdateInput, mcpEnabledInput, onSave } = createFixture();
    dialog.open(SETTINGS);
    cityInput.value = PADDED_CITY;
    autoUpdateInput.checked = true;
    mcpEnabledInput.checked = false;

    const submitEvent = new Event('submit', { cancelable: true });
    form.dispatchEvent(submitEvent);

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ holidayRegion: REGION, theme: THEMES.DARK, weatherCity: CITY, weatherLocation: null, autoUpdate: true, mcpEnabled: false });
  });

  it('keeps the stored weather location while the city text is unchanged', () => {
    const { dialog, form, onSave } = createFixture();
    dialog.open({ ...SETTINGS, weatherLocation: LOCATION });

    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ weatherCity: CITY, weatherLocation: LOCATION }));
  });

  it('shows the app version in the footer', () => {
    const { dialog, overlay } = createFixture();

    dialog.showVersion(APP_VERSION);

    expect(query<HTMLElement>(overlay, SELECTORS.VERSION_LABEL).textContent).toBe(VERSION_TEXT);
  });

  it('shows the mcp state, address and token', () => {
    const { dialog, overlay } = createFixture();

    dialog.showMcpStatus(MCP_STATUS);

    const stateLabel = query<HTMLElement>(overlay, SELECTORS.MCP_STATE_LABEL);
    expect(stateLabel.textContent).toBe(MCP_STATE_LABELS.failed);
    expect(stateLabel.dataset.state).toBe(MCP_STATUS.state);
    expect(query<HTMLElement>(overlay, SELECTORS.MCP_URL_LABEL).textContent).toBe(MCP_STATUS.url);
    expect(query<HTMLElement>(overlay, SELECTORS.MCP_TOKEN_LABEL).textContent).toBe(MCP_STATUS.token);
  });

  it('does not treat a late mcp status as an unsaved change', () => {
    const { dialog, overlay } = createFixture();
    dialog.open(SETTINGS);

    dialog.showMcpStatus(MCP_STATUS);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ESCAPE_KEY }));

    expect(overlay.hasAttribute(HIDDEN_ATTRIBUTE)).toBe(true);
  });

  it('hides the overlay on close', () => {
    const { dialog, overlay } = createFixture();
    dialog.open(SETTINGS);

    dialog.close();

    expect(overlay.hasAttribute(HIDDEN_ATTRIBUTE)).toBe(true);
  });

  it('closes via the cancel button', () => {
    const { dialog, overlay } = createFixture();
    dialog.open(SETTINGS);

    query<HTMLButtonElement>(overlay, SELECTORS.CANCEL_BUTTON).click();

    expect(overlay.hasAttribute(HIDDEN_ATTRIBUTE)).toBe(true);
  });
});
