/**
 * raw-colours.test.mjs: lib/raw-colours.mjs, the inventory's raw-value rule, on text that spans
 * lines, and its list of colour names held equal to the copy in check-frontend.mjs.
 * Run: node --test test/raw-colours.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAMED_COLOURS, rawColourLines } from '../lib/raw-colours.mjs';

test('the named colours are those of check-frontend.mjs', () => {
  const src = readFileSync(new URL('../check-frontend.mjs', import.meta.url), 'utf8');
  const theirs = src.match(/NAMED_COLOURS = new Set\(\s*'([^']+)'/)?.[1].split(' ');
  assert.deepEqual([...NAMED_COLOURS], theirs);
});

test('a value over several lines is flagged at the line that holds the colour, and read whole', () => {
  assert.deepEqual(rawColourLines('.a {\n  box-shadow:\n    0 0 1px #000,\n    0 0 2px var(--c);\n}\n'), [3]);
  assert.deepEqual(rawColourLines('.a { background: rgb(\n  from var(--c) r g b\n); }'), []);
  assert.deepEqual(rawColourLines('.a { background: color-mix(in srgb, var(--c), #fff); }'), [1]);
});

test('a fallback inside var(), a string and a custom property that only starts like a colour function are not colours', () => {
  assert.deepEqual(rawColourLines('.a { color: var(--c, #fff); }\n.b::after { content: "#fff red"; }\n.c { color: var(--rgb(x)); }'), []);
});
