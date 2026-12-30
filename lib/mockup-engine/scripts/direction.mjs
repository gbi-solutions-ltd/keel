#!/usr/bin/env node
/**
 * direction.mjs: a mockup's design direction against the directions chosen on this machine before.
 *
 *   node direction.mjs check|record --mockup <dir> [--direction <file>] [--history <file>]
 *   node direction.mjs preview --mockup <dir>
 *
 * The direction is the --direction file, such as a candidate's previews/<recipe>/direction.json,
 * else the config's project.direction. The history is --history, else
 * $XDG_STATE_HOME/keel/mockup-directions.jsonl when XDG_STATE_HOME is absolute, else
 * $HOME/.local/state/keel/mockup-directions.jsonl, the state folder cli/keel uses.
 *
 * check: compares the direction's recipe, colour family, fonts and layout type with each history
 *   line. A line matching all four prints `repeats a direction from <day>: ...` and exits 1, else
 *   `no past direction matches`, exit 0. The check is advisory, so it fails open: a missing history
 *   file prints `no past directions on this machine` (exit 0), one that cannot be read prints
 *   `cannot read <path>: <reason>; no comparison` (exit 0), and a line that is not JSON is named
 *   and skipped.
 * record: appends one line built from five fields and nothing else (historyLine), so no client or
 *   project name can enter the history. It stores each font that is not a generic family as a
 *   hash, `sha256:` and the first 12 hex characters of the sha256 of its lowercased name, so a
 *   brand's own face is never written in clear. Exits 1 when the file cannot be written.
 * preview: serves the mockup folder (lib/serve.mjs) and prints one URL per folder under previews/,
 *   until stopped.
 *
 * Imports no package, only node: modules, lib/args.mjs, lib/serve.mjs, lib/fixtures.mjs and
 * lib/direction-lists.mjs, so it runs from keel's engine folder before a project's toolchain is
 * installed.
 * Exit 0 ok, 1 a repeat or a history that cannot be written, 2 bad arguments (--history or
 * --direction with preview among them), a missing folder, config or direction file, no direction,
 * a recipe or layoutType outside RECIPES or LAYOUT_TYPES or a primary colour that is not #rrggbb
 * (refused before the history is read or written), no previews/ folder, or a crash.
 *
 * Exit 2 as well on a mockup with a symbolic link that does not lead to something inside it
 * (openMockup, lib/fixtures.mjs).
 */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { cli, isMain, usageError } from './lib/args.mjs';
import { serveMockup } from './lib/serve.mjs';
import { GENERIC_FONTS, LAYOUT_TYPES, RECIPES } from './lib/direction-lists.mjs';
import { openMockup } from './lib/fixtures.mjs';

// Each hue bucket from its lower bound, which it includes; red also covers 0 up to 15
const BUCKETS = [[15, 'orange'], [45, 'yellow'], [70, 'green'], [160, 'teal'], [200, 'blue'], [250, 'violet'], [290, 'magenta'], [345, 'red']];
const COMPARED = ['recipe', 'colourFamily', 'fonts', 'layoutType'];

/**
 * The family of a #rrggbb colour: neutral when saturation is below 0.15, or lightness below 0.08
 * or above 0.95, else its HSL hue's bucket.
 */
export function colourFamily(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 510;
  const s = d === 0 ? 0 : d / 255 / (1 - Math.abs(2 * l - 1));
  if (s < 0.15 || l < 0.08 || l > 0.95) return 'neutral';
  // From the 0 to 255 channels, so a hue of exactly 15 or 345 lands on its bound
  const h = max === r ? (60 * (g - b) / d + 360) % 360 : max === g ? 60 * (b - r) / d + 120 : 60 * (r - g) / d + 240;
  let family = 'red';
  for (const [from, name] of BUCKETS) if (h >= from) family = name;
  return family;
}

/** The direction's distinct type families that are not generic, sorted. */
const families = (direction) => [...new Set(Object.values(direction.type))].filter((f) => !GENERIC_FONTS.includes(f.toLowerCase())).sort();

/** sha256: and the first 12 hex characters of the sha256 of the family's lowercased name. */
const fontHash = (family) => `sha256:${createHash('sha256').update(family.toLowerCase()).digest('hex').slice(0, 12)}`;

/**
 * The history line for a direction: these five fields and nothing else, each font as its hash, so
 * no name enters it.
 */
export function historyLine(direction, day) {
  const fonts = [...new Set(families(direction).map(fontHash))].sort();
  return { day, recipe: direction.recipe, colourFamily: colourFamily(direction.colours.primary), fonts, layoutType: direction.layoutType };
}

/** Today as YYYY-MM-DD, local time: the config module's today(), copied, as it loads ajv. */
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const cannot = (msg) => {
  console.error(`direction: ${msg}`);
  process.exit(2);
};
const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : cannot(`missing ${file}`));

async function preview(dir) {
  const previews = join(dir, 'previews');
  if (!existsSync(previews)) cannot(`no previews/ folder in ${dir}`);
  const { base } = await serveMockup(dir);
  const recipes = readdirSync(previews, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const recipe of recipes) console.log(`${recipe}: ${base}/previews/${recipe}/`);
}

function check(direction, history) {
  if (!existsSync(history)) {
    console.log('no past directions on this machine');
    return 0;
  }
  const mine = historyLine(direction, null);
  let all;
  try { all = readFileSync(history, 'utf8'); } catch (e) {
    console.error(`direction: cannot read ${history}: ${e.message}; no comparison`);
    return 0;
  }
  for (const [i, text] of all.split('\n').entries()) {
    if (!text.trim()) continue;
    let past;
    try { past = JSON.parse(text); } catch {
      console.error(`direction: history line ${i + 1} skipped: not JSON`);
      continue;
    }
    if (COMPARED.every((k) => JSON.stringify(past?.[k]) === JSON.stringify(mine[k]))) {
      console.log(`repeats a direction from ${past.day}: ${mine.recipe}, ${mine.colourFamily}, ${families(direction).join(' + ') || 'generic fonts'}, ${mine.layoutType}`);
      return 1;
    }
  }
  console.log('no past direction matches');
  return 0;
}

function record(direction, history) {
  const line = JSON.stringify(historyLine(direction, today()));
  try {
    mkdirSync(dirname(history), { recursive: true });
    appendFileSync(history, `${line}\n`);
  } catch (e) {
    console.error(`direction: cannot write ${history}: ${e.message}`);
    return 1;
  }
  console.log(`recorded in ${history}: ${line}`);
  return 0;
}

async function main() {
  const { values: flags, positional: [cmd] } = cli('direction');
  if (!['check', 'record', 'preview'].includes(cmd)) usageError('direction', `unknown subcommand ${cmd}`);
  if (cmd === 'preview' && (flags.history || flags.direction)) usageError('direction', '--history and --direction apply to check and record');
  if (!flags.mockup) usageError('direction', '--mockup is required');
  const dir = openMockup('direction', flags.mockup);
  if (!existsSync(dir)) cannot(`missing ${dir}`);
  if (cmd === 'preview') return preview(dir);
  const direction = flags.direction ? readJson(resolve(flags.direction)) : readJson(join(dir, 'mockup.config.json')).project?.direction;
  if (!direction) cannot('no project.direction in mockup.config.json');
  if (!RECIPES.includes(direction.recipe)) cannot(`recipe ${JSON.stringify(direction.recipe)} is not one of ${RECIPES.join(', ')}`);
  if (!LAYOUT_TYPES.includes(direction.layoutType)) cannot(`layoutType ${JSON.stringify(direction.layoutType)} is not one of ${LAYOUT_TYPES.join(', ')}`);
  // colourFamily reads any other text as red
  if (!/^#[0-9A-Fa-f]{6}$/.test(direction.colours?.primary)) cannot(`colours.primary ${JSON.stringify(direction.colours?.primary)} is not #rrggbb`);
  const state = isAbsolute(process.env.XDG_STATE_HOME ?? '') ? process.env.XDG_STATE_HOME : join(homedir(), '.local', 'state');
  const history = resolve(flags.history ?? join(state, 'keel', 'mockup-directions.jsonl'));
  return cmd === 'check' ? check(direction, history) : record(direction, history);
}

if (isMain(import.meta.url)) {
  process.exitCode = await main();
}
