// Browser-spec results helper. Results come from ONE Playwright harness run
// (~/workspace/game-tools/qa-browser-specs.mjs) against the built HTML.
// Cache is keyed by build SHA-256: if the build changed since the harness
// ran, specs FAIL loudly instead of passing on stale evidence.
// Refresh: cd ~/workspace/game-tools && node qa-browser-specs.mjs
import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path';
const HOME = process.env.HOME as string;
const HTML = path.join(HOME, 'workspace/fishing-battle/fishing-battle.html');
const RESULTS = path.join(HOME, 'workspace/game-tools/qa-artifacts/browser-specs-results.json');
export function browserResult(key: string) {
  if (!fs.existsSync(RESULTS)) throw new Error('no browser results — run qa-browser-specs.mjs first');
  const r = JSON.parse(fs.readFileSync(RESULTS, 'utf8'));
  const hash = crypto.createHash('sha256').update(fs.readFileSync(HTML)).digest('hex').slice(0, 16);
  if (r._meta?.buildHash !== hash)
    throw new Error(`stale browser results (build ${r._meta?.buildHash} != current ${hash}) — rerun qa-browser-specs.mjs`);
  if (!r[key]) throw new Error(`browser scenario '${key}' missing from harness results`);
  return r[key] as { pass: boolean; detail: string; driven: string };
}
