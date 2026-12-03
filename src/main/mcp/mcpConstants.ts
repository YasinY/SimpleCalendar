import { MAX_EVENT_RANGE_DAYS } from '@main/validation/eventLimits';

export const MCP_HOST = '127.0.0.1';
export const MCP_DEFAULT_PORT = 47821;
export const MCP_PATH = '/mcp';
export const MCP_URL_SCHEME = 'http://';
export const MCP_PORT_ENV_VARIABLE = 'SIMPLECALENDAR_MCP_PORT';
export const MCP_TOKEN_FILE_NAME = 'mcp-token.json';
export const MCP_TOKEN_BYTES = 32;
export const MCP_SERVER_NAME = 'simplecalendar';
export const MCP_SERVER_TITLE = 'SimpleCalendar';

export const MCP_STATES = {
  STOPPED: 'stopped',
  RUNNING: 'running',
  FAILED: 'failed'
} as const;

const RANGE_LIMIT = MAX_EVENT_RANGE_DAYS + ' days';

export const TOOL_NAMES = {
  LIST_EVENTS: 'list_events',
  CREATE_EVENT: 'create_event',
  UPDATE_EVENT: 'update_event',
  DELETE_EVENT: 'delete_event'
} as const;

export const TOOL_TITLES = {
  LIST_EVENTS: 'List calendar events',
  CREATE_EVENT: 'Create calendar event',
  UPDATE_EVENT: 'Update calendar event',
  DELETE_EVENT: 'Delete calendar event'
} as const;

export const TOOL_DESCRIPTIONS = {
  LIST_EVENTS:
    'Lists every event occurrence between two dates (inclusive, at most ' +
    RANGE_LIMIT +
    ' apart), optionally filtered by a text query on title and notes. ' +
    'Recurring events yield one entry per occurrence: its "date" is the occurrence date and "recurrence" is not null. ' +
    'Call this first to obtain the "id" needed for update_event and delete_event.',
  CREATE_EVENT:
    'Creates a calendar event. Timed events need "time"; all-day events set "allDay" to true instead. ' +
    'Set "endDate" for multi-day events and "recurrence" for repeating events.',
  UPDATE_EVENT:
    'Changes an existing event. Only the fields that are passed change, everything else is kept; pass null to clear an optional field. ' +
    'For a recurring event "scope" is required: "occurrence" changes only the occurrence on "occurrenceDate" and detaches it from the series, ' +
    '"series" changes every occurrence. When moving a whole series, pass "occurrenceDate" together with the new "date" so the series shifts by that distance.',
  DELETE_EVENT:
    'Deletes an event. For a recurring event "scope" is required: "occurrence" removes only the occurrence on "occurrenceDate", "series" removes every occurrence. ' +
    'Confirm with the user before deleting a whole series.'
} as const;

export const FIELD_DESCRIPTIONS = {
  DATE: 'Local calendar date as yyyy-mm-dd',
  TIME: 'Local 24h time as HH:mm',
  FROM: 'First day of the range, yyyy-mm-dd',
  TO: 'Last day of the range (inclusive), yyyy-mm-dd',
  QUERY: 'Case-insensitive text that must appear in the title or the notes',
  ID: 'Event id as returned by list_events',
  OCCURRENCE_DATE: 'The "date" of the targeted occurrence of a recurring event, as returned by list_events',
  SCOPE: 'Required for recurring events: "occurrence" for a single occurrence, "series" for all of them',
  TITLE: 'Event title',
  START_DATE: 'Start date, yyyy-mm-dd',
  END_DATE: 'Last day of a multi-day event, yyyy-mm-dd; null or omitted for a single day',
  START_TIME: 'Start time as HH:mm; required unless the event is all-day',
  END_TIME: 'End time as HH:mm; null or omitted for an open end',
  ALL_DAY: 'True for an all-day event without times',
  NOTES: 'Free text notes',
  COLOR: 'Color of the event; null or omitted for the default color',
  REMINDER: 'Minutes before the start at which a desktop notification is shown; null or omitted for none',
  RECURRENCE: 'Repetition rule; null or omitted for a one-time event',
  INTERVAL: 'Repeat every n days, weeks, months or years',
  UNTIL: 'Last date on which an occurrence may start; null for no end'
} as const;

export const TOOL_ERRORS = {
  RANGE_REVERSED: '"from" must not be after "to".',
  RANGE_TOO_LARGE: 'The range may span at most ' + RANGE_LIMIT + '. Split the request into smaller ranges.',
  EVENT_NOT_FOUND: 'No event with this id exists. Call list_events to look up the current ids.',
  SCOPE_REQUIRED: 'This event is recurring. Pass scope "occurrence" (with occurrenceDate) or scope "series".',
  OCCURRENCE_DATE_REQUIRED: 'Scope "occurrence" needs "occurrenceDate", the date of the targeted occurrence.',
  OCCURRENCE_NOT_FOUND: 'The series has no occurrence on this occurrenceDate. Call list_events to look up the occurrence dates.',
  TITLE_REQUIRED: 'The title must not be empty.',
  TIME_REQUIRED: 'A timed event needs "time" (HH:mm). Pass "time" or set "allDay" to true.',
  END_DATE_BEFORE_START: '"endDate" must not be before "date".',
  END_TIME_NOT_AFTER_START: '"endTime" must be after "time" for an event that ends on the same day.',
  UNTIL_BEFORE_START: 'The recurrence "until" date must not be before "date".'
} as const;

export const MCP_INSTRUCTIONS_PREFIX =
  "Tools for the user's personal SimpleCalendar. Dates are local calendar dates (yyyy-mm-dd), times are local 24h times (HH:mm). " +
  'Look events up with list_events before changing or deleting them. Today is ';
export const MCP_INSTRUCTIONS_SUFFIX = '.';

export const HTTP_STATUS = {
  UNAUTHORIZED: 401,
  NOT_FOUND: 404
} as const;
export const AUTHORIZATION_SCHEME_PREFIX = 'Bearer ';
export const AUTHENTICATE_HEADER = 'WWW-Authenticate';
export const AUTHENTICATE_CHALLENGE = 'Bearer realm="SimpleCalendar"';
export const MCP_START_FAILED_MESSAGE = 'mcp server failed to start';
