import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

export const APP_DIR = path.resolve(process.env.APP_DIR || path.join(import.meta.dirname, '..', '..'));
export const MAIN_JS = path.join(APP_DIR, 'main.js');

export function loadMain() {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  globalThis.document = { addEventListener: () => {} };
  globalThis.window = {};
  const require = createRequire(import.meta.url);
  delete require.cache[MAIN_JS];
  return require(MAIN_JS);
}

export function mainSource() {
  return fs.readFileSync(MAIN_JS, 'utf8');
}
