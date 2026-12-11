// Release notes live in public/version.json: the web build serves the same file at /version.json,
// so a running app can compare its own release id with the newest one. Add a release at the top each time.
import info from '../../public/version.json';

export type Release = { id: string; version: string; label: string; title: string; items: string[] };
export type VersionInfo = { current: string; releases: Release[] };
export const VERSION_INFO = info as VersionInfo;
export const CURRENT = VERSION_INFO.current;
export const TIP_URL = 'https://ko-fi.com/theopsdesk' as const;

// Company contact (Sam, Dec 11): website only; contact goes through in-app Support. Empty rows are hidden.
export const COMPANY = { name: 'The Ops Desk', city: 'Ottawa', email: '', site: 'https://theopsdesk.ca' };
