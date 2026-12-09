/** True when running inside the Tauri desktop shell. */
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
/** True on phones/tablets (Android APK): no self-updater there, a new APK is installed over the old one. */
export const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent);
