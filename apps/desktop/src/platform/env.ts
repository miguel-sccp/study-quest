/** True when running inside the Tauri desktop shell. */
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
/** True on phones/tablets (Android APK): no self-updater there, a new APK is installed over the old one. */
export const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent);
/**
 * Where the downloads are. The web version is served at <site>/app/, so the site's download section is
 * one folder up; the installed apps go to the published site.
 */
export const SITE_URL = 'https://miguel-sccp.github.io/study-quest-releases/';
export const DOWNLOAD_URL = isTauri ? `${SITE_URL}#baixar` : '../#baixar';
