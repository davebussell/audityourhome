// Runs src/lib/account/*.test.ts with Node's built-in test runner.
// esbuild (already a dependency of Astro) bundles the TypeScript and JSON imports first.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(path.join(tmpdir(), 'home-test-'));
const out = path.join(dir, 'energy.test.mjs');
await build({
  stdin: { contents: "import './energy.test'; import './findings.test';", resolveDir: path.join(root, 'src/lib/account'), loader: 'ts' },
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  loader: { '.json': 'json' },
  logLevel: 'warning',
});
const r = spawnSync(process.execPath, ['--test', out], { stdio: 'inherit' });
rmSync(dir, { recursive: true, force: true });
process.exit(r.status ?? 1);
