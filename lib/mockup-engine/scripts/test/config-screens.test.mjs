/**
 * config-screens.test.mjs: configProblems (check-config, inventory) also reports the screen and
 * viewport collisions visual-diff refuses, so they surface before a browser run, and a screen whose
 * page is under the top-level previews/.
 * Run: node --test test/config-screens.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configProblems } from '../lib/project.mjs';

test('duplicate screen names are a config problem', () => {
  const problems = configProblems({ screens: [{ name: 'a', page: 'pages/a.html' }, { name: 'a', page: 'pages/b.html' }] });
  assert.ok(problems.some((p) => /screens\[1\]/.test(p)), problems.join('\n'));
});

test('duplicate viewport names are a config problem', () => {
  const problems = configProblems({ viewports: [{ name: 'm', width: 390, height: 800 }, { name: 'm', width: 400, height: 800 }], screens: [] });
  assert.ok(problems.some((p) => /viewports\[1\]/.test(p)), problems.join('\n'));
});

test('a screen whose page is under the top-level previews/ is exactly one config problem, naming the page', () => {
  assert.deepEqual(configProblems({ screens: [{ name: 'home', page: 'previews/ledger/index.html' }] }),
    ['screens[0].page: previews/ledger/index.html is under previews/, and a direction preview is never a screen']);
});

test('a previews/ page is read without its query and a leading ./, and named as written', () => {
  assert.deepEqual(configProblems({ screens: [{ name: 'home', page: './previews/ledger/index.html?as=admin' }] }),
    ['screens[0].page: ./previews/ledger/index.html?as=admin is under previews/, and a direction preview is never a screen']);
});

test('a previews/ page written from the root, or round through another folder, is one too', () => {
  for (const page of ['/previews/ledger/index.html', 'pages/../previews/ledger/index.html', '%70reviews/ledger/index.html'])
    assert.deepEqual(configProblems({ screens: [{ name: 'home', page }] }), [`screens[0].page: ${page} is under previews/, and a direction preview is never a screen`]);
});

test('a page named previews.html is not under previews/ and is no config problem', () => {
  assert.deepEqual(configProblems({ screens: [{ name: 'home', page: 'pages/previews.html' }] }), []);
});

test('a previews/ folder below the top level is no config problem', () => {
  assert.deepEqual(configProblems({ screens: [{ name: 'home', page: 'assets/previews/a.html' }] }), []);
});
