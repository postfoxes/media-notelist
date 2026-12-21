import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { expectedManifest } from '../scripts/gen-sw-manifest.mjs';

test('app/sw-manifest.js lists every app file and the current version (run: node scripts/gen-sw-manifest.mjs)', async () => {
  const actual = await readFile(new URL('../app/sw-manifest.js', import.meta.url), 'utf8');
  assert.equal(actual.replace(/\r\n/g, '\n'), await expectedManifest());
});
