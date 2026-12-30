/**
 * fixtures.mjs: how a mockup from someone else is opened and read. openMockup is where every command
 * takes its mockup folder, and stops at a symbolic link that does not lead to something inside it
 * (ADR-0026). What the mockup's own JavaScript holds comes back as plain JSON: its data/fixtures.js for import-mockup and
 * the contract check, and through readMockupCode the shapes, icon table, shell nav and strings. The
 * code runs in the browser, never in node (mockup-code.mjs).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const READER = fileURLToPath(new URL('./mockup-code.mjs', import.meta.url));

/** What read gives, or null where there is no such path, or none that node can follow. */
const unlessGone = (read) => {
  try { return read(); } catch (e) { if (['ENOENT', 'ELOOP', 'ENOTDIR'].includes(e.code)) return null; throw e; }
};

/**
 * Every symbolic link in the mockup that does not lead to something inside it, each as the reason to
 * refuse it, with every named pipe and every name node cannot open again. One that cannot be followed is refused, not
 * passed: a read can open what realpath cannot place. No folder is left out: a link that stays
 * inside could lead to one that was, and past it (ADR-0026).
 */
export function linkProblems(mockup) {
  const out = [];
  const walk = (dir) => {
    // Nothing there: no such mockup, or a folder that another check of the same run has just emptied
    for (const e of unlessGone(() => readdirSync(join(mockup, dir), { withFileTypes: true })) ?? []) {
      const path = `${dir}${e.name}`;
      // node puts this character where a name's bytes are not UTF-8, and the name then opens nothing
      if (e.name.includes('\uFFFD')) out.push(`${path} has a name that is not UTF-8 text: rename it`);
      else if (e.isDirectory()) walk(`${path}/`);
      else if (e.isFIFO()) out.push(`${path} is a named pipe, not a file: remove it`); // a read of it never ends
      else if (e.isSymbolicLink()) {
        try { insideMockup(mockup, path); } catch (err) { if (err.code) throw err; out.push(err.message); }
      }
    }
  };
  walk('');
  return out;
}

/**
 * The mockup folder a command was given, as an absolute path. Every command opens its mockup here,
 * before it reads or writes anything: a link that does not lead to something inside it ends the
 * command (exit 2), so no read after this needs a check of its own.
 */
export function openMockup(command, dir) {
  const mockup = resolve(dir);
  const out = linkProblems(mockup);
  for (const reason of out) console.error(`${command}: ${reason}`);
  if (out.length) process.exit(2);
  return mockup;
}

/** Where a mockup's file or folder really is. Refuses one that a link leads out of the mockup to, back to its own folder, or nowhere. */
export function insideMockup(mockup, path) {
  const root = realpathSync.native(mockup);
  const real = unlessGone(() => realpathSync.native(join(mockup, path)));
  if (real === null) throw new Error(`${path} is missing, or leads nowhere through a symbolic link: remove it or copy the file in`);
  if (real === root) throw new Error(`${path} leads back to the mockup's own folder through a symbolic link: remove it`);
  if (!real.startsWith(root + sep)) throw new Error(`${path} leads outside the mockup through a symbolic link: copy it in`);
  return real;
}

/**
 * What one of mockup-code.mjs's readers gets from the source. Throws with its reason when it
 * cannot, as for a file that never ends, and with a code (isCrash, lib/args.mjs) when the browser
 * did not run.
 */
export function readMockupCode(reader, input) {
  const r = spawnSync(process.execPath, [READER], { input: JSON.stringify({ reader, input }), encoding: 'utf8', maxBuffer: Infinity });
  if (r.status !== 0) throw Object.assign(new Error(`the browser that reads the mockup's code did not run: ${r.stderr?.trim() || r.error?.message || r.signal}`), { code: 'ERR_MOCKUP_READER' });
  const { value, error } = JSON.parse(r.stdout);
  if (error !== undefined) throw new Error(error);
  return value;
}

/** window.FIXTURES from <mockup>/data/fixtures.js, as plain JSON. Throws when absent or not JSON. */
export function readFixtures(mockup) {
  if (!existsSync(join(mockup, 'data/fixtures.js'))) throw new Error('data/fixtures.js not found');
  return readMockupCode('fixtures', readFileSync(insideMockup(mockup, 'data/fixtures.js'), 'utf8'));
}
