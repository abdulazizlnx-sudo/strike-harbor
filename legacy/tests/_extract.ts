// Extracts REAL slices of src/game.js and evaluates them with minimal
// stubs. No duplicated game logic: if source behavior changes, tests see it.
// Fails loudly if a marker disappears (renamed code must update tests).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
export const SRC = fs.readFileSync(path.join(here, '../src/game.js'), 'utf8');
export function slice(start: string, end: string): string {
  const a = SRC.indexOf(start), b = SRC.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error(`extract markers missing: ${start} .. ${end}`);
  return SRC.slice(a, b);
}
export function evalSlice(code: string, ret: string, prelude = ''): any {
  return new Function(prelude + code + `;return {${ret}};`)();
}
