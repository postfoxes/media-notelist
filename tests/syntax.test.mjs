// Every browser module must parse: unit tests import only some of them, so a syntax slip in a view
// would otherwise reach the browser unnoticed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? files(join(dir, d.name)) : d.name.endsWith('.js') ? [join(dir, d.name)] : []));

test('every app/**/*.js module parses', () => {
  const bad = [];
  for (const f of files('app')) {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(f), encoding: 'utf8' });
    if (r.status !== 0) bad.push(`${f}: ${r.stderr.split('\n').find(l => /Error/.test(l)) || 'parse error'}`);
  }
  assert.deepEqual(bad, []);
});

test('every relative import points to a file that exists', () => {
  const bad = [];
  for (const f of files('app')) {
    for (const [, spec] of readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^']+)'/g)) {
      if (!existsSync(join(dirname(f), spec))) bad.push(`${f}: ${spec}`);
    }
  }
  assert.deepEqual(bad, []);
});
