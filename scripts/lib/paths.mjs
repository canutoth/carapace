// project paths + loading the built species catalog

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RAW_DIR = join(ROOT, 'data', 'raw');
export const DETAILS_DIR = join(ROOT, 'data', 'details');
export const IMAGE_CACHE = join(ROOT, 'data', 'image-cache.json');
export const SPECIES_FILE = join(ROOT, 'public', 'data', 'species.json');
export const DETAILS_OUT = join(ROOT, 'public', 'data', 'details');

export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
export const loadSpecies = () => readJson(SPECIES_FILE);

// true when the module is the script node was started with (not imported)
export const isMain = (meta) => meta.url === `file://${process.argv[1]}`;

// --name value from argv as a number, or the default
export function numArg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
}
