import { z } from 'zod';
import { isPlainObject } from './plainObject';
import { THEMES } from '@shared/theme';
import { VIEW_MODES } from '@shared/viewMode';
import type { Settings } from '@shared/settings';

const MAX_REGION_LENGTH = 32;
const MAX_CITY_LENGTH = 80;
const MAX_LOCATION_NAME_LENGTH = 200;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

const weatherLocation = z.object({
  city: z.string().max(MAX_CITY_LENGTH),
  name: z.string().max(MAX_LOCATION_NAME_LENGTH),
  latitude: z.number().min(-MAX_LATITUDE).max(MAX_LATITUDE),
  longitude: z.number().min(-MAX_LONGITUDE).max(MAX_LONGITUDE)
});

const SETTING_SCHEMAS: Record<keyof Settings, z.ZodType> = {
  holidayRegion: z.string().max(MAX_REGION_LENGTH),
  theme: z.enum(THEMES),
  weatherCity: z.string().max(MAX_CITY_LENGTH),
  weatherLocation: weatherLocation.nullable(),
  viewMode: z.enum(VIEW_MODES),
  autoUpdate: z.boolean(),
  mcpEnabled: z.boolean()
};

export function pickValidSettings(source: unknown): Partial<Settings> {
  if (!isPlainObject(source)) return {};
  const picked: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(SETTING_SCHEMAS)) {
    const parsed = schema.safeParse(source[key]);
    if (key in source && parsed.success) picked[key] = parsed.data;
  }
  return picked as Partial<Settings>;
}
