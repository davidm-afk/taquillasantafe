/* global __APP_VERSION__, __APP_COMMIT__ */
// Valores inyectados por vite.config.js al compilar (versión de package.json + commit).
export const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
export const COMMIT = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : '';
export const VERSION_LABEL = COMMIT ? `v${VERSION} · ${COMMIT}` : `v${VERSION}`;
