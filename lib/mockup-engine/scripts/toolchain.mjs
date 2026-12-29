#!/usr/bin/env node
/**
 * toolchain.mjs: the preflight every engine step that needs Node runs first, and the install it
 * asks for. It refuses, with the reason, a runtime the engine is not tested on, and a toolchain that
 * is not installed as locked.
 *
 *   node toolchain.mjs --project <dir>              check the project's toolchain; print S=<scripts>
 *   node toolchain.mjs --install <dir>              install it there (reaches the registry: ask first)
 *   node toolchain.mjs [--dir <scripts dir>] [--runtime-only]   check an install in place
 *
 * Runtime: Node is an LTS release (process.release.lts) of a tested line at or above its floor;
 * npm is at least the version whose install-script policy the .npmrc files rely on (supply-chain-scan: allow npm's project config, named, not read here); no variable
 * sends Playwright's browser download elsewhere.
 *
 * A project's toolchain is a copy of this engine in <dir>/.mockup-engine/toolchain/ (the scripts,
 * templates and schema, never another project's install), kept out of the project's git by a
 * .gitignore of `*` in .mockup-engine/, its packages from `npm ci --ignore-scripts`, and its browser
 * in its own browsers/ folder, checked against browsers.json; npm's cache and logs stay in
 * .mockup-engine/ too. Removing the folder removes all of it but the record below.
 *
 * The project cannot vouch for it: a repository could bring a toolchain of its own. An install is
 * recorded on this machine, in <state>/keel/mockup-toolchains/<sha256>.json, named by the hash of
 * everything in the folder (<state>: XDG_STATE_HOME when absolute, else $HOME/.local/state). The
 * check hashes the folder again, so one keel did not install here, or that changed since, is
 * refused; the engine's fingerprint in the record tells one from another engine version. Neither
 * mode goes through a symbolic link at .mockup-engine/ or toolchain/. ADR-0024.
 *
 * Exit 0 fit to run (or installed), 1 the browser downloaded is not the one recorded, 2 not fit to
 * run or the install failed (each reason printed, and the one command to run when it is missing).
 * The policy and its reasons: DEPENDENCIES.md.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cli, usageError } from './lib/args.mjs';
import { folderHash, verifyBrowser } from './lib/browsers.mjs';
import { plantedLink, writeReport } from './lib/report-files.mjs';
import { installProblems, runtimeProblems } from './lib/toolchain.mjs';

const { values } = cli('toolchain');
const SCRIPTS = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.dirname(SCRIPTS);
const modes = ['dir', 'project', 'install'].filter((k) => values[k] != null);
if (modes.length > 1) usageError('toolchain', `--${modes.join(' and --')} are separate modes`);
if (values['runtime-only'] && (values.project || values.install)) usageError('toolchain', '--runtime-only applies to the in-place check');

const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npm = spawnSync(NPM, ['--version'], { encoding: 'utf8' });
const npmVersion = npm.status === 0 ? npm.stdout.trim() : null;
const problems = runtimeProblems({ version: process.version, lts: process.release.lts, npmVersion, env: process.env });
const runtime = `Node ${process.version} (${process.release.lts}, LTS), npm ${npmVersion}`;
const say = (m) => console.log(`toolchain: ${m}`);
function refuse(lines, code = 2) {
  for (const l of lines) say(l);
  process.exit(code);
}
if (problems.length) refuse(problems);

/** What an install copies: everything in the engine but installs, outputs and the scripts' tests. */
const SKIP = new Set(['node_modules', '.mockup-engine', 'browsers']);
const copied = (src) => !SKIP.has(path.basename(src)) && path.relative(ENGINE, src) !== path.join('scripts', 'test');

/** The engine's fingerprint: every file an install copies, by path and content. */
function fingerprint() {
  const lines = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (!copied(p)) continue;
      if (e.isDirectory()) walk(p);
      else lines.push(`${path.relative(ENGINE, p)} ${createHash('sha256').update(readFileSync(p)).digest('hex')}`);
    }
  };
  walk(ENGINE);
  return createHash('sha256').update(lines.join('\n')).digest('hex');
}

if (values.install || values.project) {
  const project = path.resolve(values.install ?? values.project);
  if (!existsSync(project) || !statSync(project).isDirectory()) usageError('toolchain', `${project} is not a folder`);
  const home = path.join(project, '.mockup-engine');
  const T = path.join(home, 'toolchain');
  const browsers = path.join(T, 'browsers');
  const state = path.isAbsolute(process.env.XDG_STATE_HOME ?? '') ? process.env.XDG_STATE_HOME : path.join(homedir(), '.local', 'state');
  const records = path.join(state, 'keel', 'mockup-toolchains');
  // Playwright leaves this empty file beside a browser once the machine has the libraries it needs:
  // at the install, or at a later launch
  const marker = (p) => path.basename(p) === 'DEPENDENCIES_VALIDATED' && statSync(p).size === 0;
  /** What is in the toolchain now, and where a record of it would be. */
  const contents = () => {
    const { files, sha256 } = folderHash(T, { links: true, skip: marker });
    return { files, record: path.join(records, `${sha256}.json`) };
  };
  /** A record, or null: none, or one cut off as it was written. */
  const read = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
  const installCmd = `node ${JSON.stringify(path.join(SCRIPTS, 'toolchain.mjs'))} --install ${JSON.stringify(project)}`;
  const link = plantedLink(T, project);
  if (link) refuse([`${link} is a symbolic link: no toolchain is installed or run through it`]);

  if (values.project) {
    const now = existsSync(T) ? contents() : null;
    const rec = now && read(now.record);
    const why = !now ? ['no toolchain installed in this project']
      : rec?.files !== now.files ? ['the toolchain in this project is not one keel installed on this machine, or it changed since']
        : rec.fingerprint !== fingerprint() ? ['the toolchain installed here is from another engine version'] : [];
    if (why.length) refuse([...why, `install it (reaches registry.npmjs.org and Playwright's CDN, about 230 MB; ask first): ${installCmd}`]);
    say(`${runtime}; the project's toolchain is installed as locked; browser ${rec.browser}${rec.browser === 'unrecorded' ? ' (no hash recorded for this platform)' : ''}`);
    console.log(`S=${path.join(T, 'scripts')}`);
    process.exit(0);
  }

  // --install: a fresh copy, its packages as locked with no install scripts, then its browser. First,
  // that it can be recorded: 230 MB with no record would be asked for again.
  try {
    mkdirSync(records, { recursive: true });
    rmSync(mkdtempSync(path.join(records, 'try-')), { recursive: true });
  } catch (e) {
    refuse([`the install is recorded in ${records}, which cannot be written (${e.code}): allow writes there, or set XDG_STATE_HOME to a folder outside the project`]);
  }
  mkdirSync(home, { recursive: true });
  const ignore = path.join(home, '.gitignore');
  if (!existsSync(ignore)) writeReport(ignore, '# The engine writes outputs and its toolchain here; none of it belongs in git.\n*\n');
  for (const old of [T, path.join(home, 'npm-cache'), path.join(home, 'npm-logs')]) rmSync(old, { recursive: true, force: true });
  cpSync(ENGINE, T, { recursive: true, filter: copied });
  // npm's cache, logs and update check would otherwise land in the user's home: keep them here.
  const npmEnv = { ...process.env, npm_config_cache: path.join(home, 'npm-cache'), npm_config_logs_dir: path.join(home, 'npm-logs'), npm_config_update_notifier: 'false' };
  const ci = spawnSync(NPM, ['ci', '--ignore-scripts', '--no-workspaces', '--no-audit', '--no-fund'], { cwd: path.join(T, 'scripts'), stdio: 'inherit', env: npmEnv });
  // an app's build may scan the project for class names, and a cache holds the text of every package
  rmSync(npmEnv.npm_config_cache, { recursive: true, force: true });
  if (ci.status !== 0) refuse([`npm ci failed in ${path.join(T, 'scripts')} (exit ${ci.status})`]);
  // before anything from it runs
  const unlocked = installProblems(path.join(T, 'scripts'));
  if (unlocked.length) refuse(unlocked.slice(0, 10));
  // browsers-env.mjs first here too: Playwright would load a package it finds in the project
  const first = `--import=${pathToFileURL(path.join(T, 'scripts/lib/browsers-env.mjs')).href}`;
  const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsers, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} ${first}`.trim() };
  const pw = spawnSync(path.join(T, 'scripts/node_modules/.bin/playwright'), ['install', 'chromium-headless-shell'], { cwd: path.join(T, 'scripts'), stdio: 'inherit', env });
  if (pw.status !== 0) refuse([`the browser download failed (exit ${pw.status})`]);
  const check = verifyBrowser(browsers);
  if (check.status === 'mismatch') refuse([`the browser in ${check.dir} is not the one recorded for ${check.key}: ${check.got.files} files, sha256 ${check.got.sha256}; recorded ${check.want.files}, ${check.want.sha256}. Not used: install again, and report it if it persists`], 1);
  if (check.status === 'missing') refuse([`no headless shell under ${browsers} after the download`]);
  const { files, record } = contents();
  writeFileSync(record, `${JSON.stringify({ fingerprint: fingerprint(), files, installedAt: new Date().toISOString(), runtime, browser: check.status }, null, 2)}\n`);
  say(`installed in ${T}; browser ${check.status}${check.status === 'unrecorded' ? ` (no hash recorded for ${check.key}: it runs, unverified)` : ''}`);
  console.log(`S=${path.join(T, 'scripts')}`);
  process.exit(0);
}

const dir = path.resolve(values.dir ?? SCRIPTS);
const install = values['runtime-only'] ? [] : installProblems(dir);
if (!install.length) {
  say(`${runtime}${values['runtime-only'] ? '' : `, ${dir} installed as locked`}`);
  process.exit(0);
}
for (const p of install.slice(0, 10)) say(p);
if (install.length > 10) say(`and ${install.length - 10} more`);
refuse([`install the locked tree (reaches registry.npmjs.org; ask first): cd ${JSON.stringify(dir)} && npm ci --ignore-scripts`]);
