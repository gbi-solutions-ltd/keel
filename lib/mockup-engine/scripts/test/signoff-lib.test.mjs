/**
 * signoff-lib.test.mjs: lib/signoff.mjs on a minimal mockup, called directly. The contract must be
 * OpenAPI 3.1 (the sample backend refuses 3.0); a fixture mapping that checks no value fails; the
 * manifest freezes dotfiles from manifest version 2 on, while a round recorded under version 1 is
 * still verified under version 1, so an old sign-off stays valid; from version 3 it leaves the
 * top-level previews/ out, so keeping or deleting a preview after a version 3 round changes
 * nothing. The config's design part keeps project.direction, so editing it after sign-off unsigns
 * the mockup.
 * Opens no page of the mockup. Run: node --test test/signoff-lib.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { MANIFEST_VERSION, checkContract, designConfig, manifest, signoffStatus } from '../lib/signoff.mjs';

const CONFIG = { name: 'x', timezoneId: 'Europe/Paris', screens: [{ name: 'a', page: 'pages/a.html' }], project: { contract: { source: 'drafted' } } };
const contract = (version = '3.1.0', fixture = 'items') => `openapi: ${version}
info: { title: t, version: 1.0.0 }
paths: {}
components:
  schemas:
    Item:
      x-mockup-fixture: ${fixture}
      type: object
      required: [id]
      properties:
        id: { type: string }
`;

function mockup({ fixtures = { items: [{ id: 'a' }] }, version, fixture } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'signoff-lib-'));
  for (const d of ['pages', 'data', 'api', 'docs']) mkdirSync(join(dir, d));
  writeFileSync(join(dir, 'pages/a.html'), '<p>a</p>');
  writeFileSync(join(dir, 'data/fixtures.js'), `window.FIXTURES = ${JSON.stringify(fixtures)};`);
  writeFileSync(join(dir, 'api/openapi.yaml'), contract(version, fixture));
  writeFileSync(join(dir, 'mockup.config.json'), JSON.stringify(CONFIG));
  return dir;
}
const add = (dir, files) => { for (const f of files) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), 'x'); } };
const record = (dir, round) => writeFileSync(join(dir, 'docs/signoff.json'), JSON.stringify({ rounds: [{ round: 1, by: 'x', date: '2026-11-20', contract: { path: 'api/openapi.yaml', sha256: checkContract(dir, CONFIG).sha256 }, config: designConfig(CONFIG), ...round }] }));

test('the contract must be OpenAPI 3.1, as the sample backend reads it', () => {
  const dir = mockup({ version: '3.0.3' });
  try {
    const c = checkContract(dir, CONFIG);
    assert.ok(c.problems.some((p) => /openapi 3\.0\.3: sign-off needs OpenAPI 3\.1/.test(p)), c.problems.join('\n'));
    assert.deepEqual(checkContract(mockup(), CONFIG).problems, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a fixture mapping that checks no value is a problem', () => {
  const empty = mockup({ fixtures: { items: [] } });
  const emptyMap = mockup({ fixtures: { items: {} }, fixture: "'items.*'" });
  try {
    const a = checkContract(empty, CONFIG);
    assert.ok(a.problems.includes('Item: x-mockup-fixture items: FIXTURES.items is empty, so the mapping checks nothing'), a.problems.join('\n'));
    assert.deepEqual(a.warnings, [], 'the key is named, only empty');
    const b = checkContract(emptyMap, CONFIG);
    assert.ok(b.problems.includes('Item: x-mockup-fixture items.*: FIXTURES.items is empty, so the mapping checks nothing'), b.problems.join('\n'));
  } finally { for (const d of [empty, emptyMap]) rmSync(d, { recursive: true, force: true }); }
});

test('the manifest freezes dotfiles, never .git or .DS_Store; version 1 is kept for old rounds', () => {
  const dir = mockup();
  try {
    writeFileSync(join(dir, '.hidden.js'), 'x');
    writeFileSync(join(dir, 'pages/.fragment.html'), 'x');
    writeFileSync(join(dir, '.DS_Store'), 'x');
    writeFileSync(join(dir, 'pages/.DS_Store'), 'x');
    mkdirSync(join(dir, '.git'));
    writeFileSync(join(dir, '.git/HEAD'), 'x');
    mkdirSync(join(dir, '.mockup-engine'));
    writeFileSync(join(dir, '.mockup-engine/a.png'), 'x');
    assert.equal(MANIFEST_VERSION, 3);
    const now = Object.keys(manifest(dir, { exclude: ['api/openapi.yaml'] }));
    assert.deepEqual(now, ['.hidden.js', 'data/fixtures.js', 'pages/.fragment.html', 'pages/a.html']);
    assert.deepEqual(Object.keys(manifest(dir, { exclude: ['api/openapi.yaml'], version: 1 })), ['data/fixtures.js', 'pages/a.html']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a dotfile added after sign-off unsigns a version 2 round; a version 1 round is verified as before', () => {
  const dir = mockup();
  try {
    record(dir, { manifestVersion: 2, files: manifest(dir, { exclude: ['api/openapi.yaml'] }) });
    assert.equal(signoffStatus(dir, CONFIG).signed, true, signoffStatus(dir, CONFIG).problems.join('\n'));
    writeFileSync(join(dir, '.hidden.js'), 'x');
    const s = signoffStatus(dir, CONFIG);
    assert.equal(s.signed, false);
    assert.match(s.problems.join('\n'), /\.hidden\.js added/);
    record(dir, { files: manifest(dir, { exclude: ['api/openapi.yaml'], version: 1 }) });
    assert.equal(signoffStatus(dir, CONFIG).signed, true, 'a round with no manifestVersion is checked under version 1');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('from manifest version 3 the freeze leaves the top-level previews/ out and still hashes a nested one; versions 1 and 2 hash it', () => {
  const dir = mockup();
  try {
    add(dir, ['previews/ledger/index.html', 'previews/ledger/direction.json', 'assets/previews/a.png']);
    assert.deepEqual(Object.keys(manifest(dir, { exclude: ['api/openapi.yaml'] })), ['assets/previews/a.png', 'data/fixtures.js', 'pages/a.html']);
    const all = ['assets/previews/a.png', 'data/fixtures.js', 'pages/a.html', 'previews/ledger/direction.json', 'previews/ledger/index.html'];
    assert.deepEqual(Object.keys(manifest(dir, { exclude: ['api/openapi.yaml'], version: 2 })), all);
    assert.deepEqual(Object.keys(manifest(dir, { exclude: ['api/openapi.yaml'], version: 1 })), all);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('keeping the chosen preview after a version 3 sign-off leaves the mockup signed', () => {
  const dir = mockup();
  try {
    record(dir, { manifestVersion: 3, files: manifest(dir, { exclude: ['api/openapi.yaml'], version: 3 }) });
    add(dir, ['previews/ledger/index.html']);
    const s = signoffStatus(dir, CONFIG);
    assert.equal(s.signed, true, s.problems.join('\n'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('deleting a declined preview after a version 3 sign-off leaves the mockup signed', () => {
  const dir = mockup();
  try {
    add(dir, ['previews/workbench/index.html']);
    record(dir, { manifestVersion: 3, files: manifest(dir, { exclude: ['api/openapi.yaml'], version: 3 }) });
    rmSync(join(dir, 'previews/workbench/index.html'));
    const s = signoffStatus(dir, CONFIG);
    assert.equal(s.signed, true, s.problems.join('\n'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a version 2 round is verified under its own rule: deleting a preview after it unsigns the mockup', () => {
  const dir = mockup();
  try {
    add(dir, ['previews/ledger/index.html']);
    record(dir, { manifestVersion: 2, files: manifest(dir, { exclude: ['api/openapi.yaml'], version: 2 }) });
    rmSync(join(dir, 'previews/ledger/index.html'));
    const s = signoffStatus(dir, CONFIG);
    assert.equal(s.signed, false);
    assert.match(s.problems.join('\n'), /previews\/ledger\/index\.html removed/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

/** A complete direction, for the design part of the config. */
const DIRECTION = {
  brand: 'open',
  recipe: 'ledger',
  declined: ['workbench'],
  colours: { primary: '#750F27' },
  type: { display: 'Fraunces' },
  layoutType: 'top-bar',
  construction: {
    regions: 'No cards: regions are separated by hairline rules.',
    figures: 'Large numerals inline in a sentence.',
    tables: 'Ruled rows, no fill.',
    pageHeader: 'A breadcrumb strip above a title.',
    navigation: 'Top tabs with the section name.',
  },
  keyScreens: ['a'],
};
const withDirection = (direction) => ({ ...CONFIG, project: { contract: { source: 'drafted' }, direction } });

test('designConfig keeps project.direction whole, beside the tier 1 answers, and leaves the tier 2 contract out', () => {
  assert.deepEqual(designConfig(withDirection(DIRECTION)), { name: 'x', timezoneId: 'Europe/Paris', screens: [{ name: 'a', page: 'pages/a.html' }], project: { direction: DIRECTION } });
});

test('an edit to the direction after sign-off unsigns the mockup', () => {
  const dir = mockup();
  try {
    record(dir, { manifestVersion: 3, files: manifest(dir, { exclude: ['api/openapi.yaml'] }), config: designConfig(withDirection(DIRECTION)) });
    const changed = structuredClone(DIRECTION);
    changed.construction.tables = 'Spacious two-line rows.';
    const s = signoffStatus(dir, withDirection(changed));
    assert.equal(s.signed, false);
    assert.ok(s.problems.includes('mockup changed since sign-off round 1: mockup.config.json project.direction (sign the change off as round 2)'), s.problems.join('\n'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a config with no direction gives the same design part as before', () => {
  assert.deepEqual(designConfig(CONFIG), { name: 'x', timezoneId: 'Europe/Paris', screens: [{ name: 'a', page: 'pages/a.html' }] });
});
