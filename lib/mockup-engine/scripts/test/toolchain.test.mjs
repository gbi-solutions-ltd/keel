/**
 * toolchain.test.mjs: the preflight refuses (exit 2, with the reason) a Node that is not an LTS
 * release of a tested line at or above its floor, an npm older than the install-script policy
 * needs, a variable that redirects the browser download, and a toolchain not installed as locked;
 * it passes this engine's own install. A project's toolchain is fit only when this machine's record
 * holds the hash of everything in it, and neither installed nor run through a symbolic link.
 * Downloads nothing: stand-ins for npm and Playwright's install copy what this machine has.
 * Run: node --test test/toolchain.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { MANIFEST, shellFolder } from '../lib/browsers.mjs';
import { atLeast, installProblems, npmrcProblems, NPMRC, parseVersion, readNpmrc, runtimeProblems, SUPPORTED } from '../lib/toolchain.mjs';

const SCRIPT = fileURLToPath(new URL('../toolchain.mjs', import.meta.url));
const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const run = (args, env = {}, script = SCRIPT) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  return { code: r.status, out: r.stdout + r.stderr };
};
const ok = { version: 'v24.21.0', lts: 'Krypton', npmVersion: '11.19.0' };

test('versions: plain releases only, compared numerically', () => {
  assert.deepEqual(parseVersion('v24.21.0'), [24, 21, 0]);
  assert.equal(parseVersion('26.0.0-rc.1'), null);
  assert.ok(atLeast('24.18.10', '24.18.9'));
  assert.ok(!atLeast('24.9.0', '24.18.0'));
  assert.ok(atLeast('11.16.0', SUPPORTED.npm));
});

test('an LTS release of a tested line at or above its floor, with a recent npm, passes', () => {
  assert.deepEqual(runtimeProblems(ok), []);
  assert.deepEqual(runtimeProblems({ version: 'v24.18.0', lts: 'Krypton', npmVersion: '11.16.0' }), []);
  assert.deepEqual(runtimeProblems({ version: 'v26.13.1', lts: 'Lithium', npmVersion: '11.20.0' }), []);
});

test('each unfit runtime is refused with its reason', () => {
  const one = (rt) => runtimeProblems({ ...ok, ...rt });
  assert.match(one({ version: 'v25.2.0', lts: undefined }).join('\n'), /not an LTS release[\s\S]*line 25 is not one the engine is tested on/);
  assert.match(one({ version: 'v26.4.0', lts: undefined }).join('\n'), /v26\.4\.0 is not an LTS release/);
  assert.match(one({ version: 'v24.17.0' }).join('\n'), /older than 24\.18\.0, the lowest tested on line 24/);
  assert.match(one({ version: 'v22.22.2', lts: 'Jod' }).join('\n'), /line 22 is not one the engine is tested on/);
  assert.match(one({ version: 'v27.0.0-nightly' }).join('\n'), /not a release version/);
  assert.match(one({ npmVersion: '11.15.0' }).join('\n'), /npm 11\.15\.0 is older than 11\.16\.0/);
  assert.match(one({ npmVersion: null }).join('\n'), /npm was not found/);
  assert.match(one({ env: { PLAYWRIGHT_DOWNLOAD_HOST: 'https://mirror.example' } }).join('\n'), /PLAYWRIGHT_DOWNLOAD_HOST is set/);
  assert.match(one({ env: { PLAYWRIGHT_CHROMIUM_DOWNLOAD_HOST: 'https://mirror.example' } }).join('\n'), /PLAYWRIGHT_CHROMIUM_DOWNLOAD_HOST is set/);
});

test('the .npmrc settings: each missing or weaker one named', () => { // supply-chain-scan: allow a project's own npm config, read for its policy settings only; credential keys are never read
  assert.deepEqual(npmrcProblems({ ...NPMRC, 'min-release-age': '30' }, NPMRC), []);
  assert.deepEqual(npmrcProblems(null, NPMRC), ['no .npmrc']); // supply-chain-scan: allow a project's own npm config, read for its policy settings only; credential keys are never read
  assert.deepEqual(npmrcProblems({ ...NPMRC, 'min-release-age': '7' }, NPMRC), ['.npmrc min-release-age is 7, not at least 14']); // supply-chain-scan: allow a project's own npm config, read for its policy settings only; credential keys are never read
  const { 'strict-allow-scripts': _, ...rest } = NPMRC;
  assert.deepEqual(npmrcProblems(rest, NPMRC), ['.npmrc strict-allow-scripts is unset, not true']); // supply-chain-scan: allow a project's own npm config, read for its policy settings only; credential keys are never read
});

test('reading a project npm config never holds its credentials', () => {
  const dir = mkdtempSync(join(tmpdir(), 'toolchain-rc-'));
  try {
    const lines = ['save-exact=true', '//registry.npmjs.org/:_authToken=npm_secret', '_auth=c2VjcmV0', '//r.example/:_password=x', 'email=a@example.invalid', 'certfile=/k.pem', 'min-release-age=14'];
    writeFileSync(join(dir, '.npmrc'), `${lines.join('\n')}\n`); // supply-chain-scan: allow a planted project npm config in a temp folder, to show its credential lines are never read
    const rc = readNpmrc(dir);
    assert.deepEqual(rc, { 'save-exact': 'true', 'min-release-age': '14' });
    assert.ok(!JSON.stringify(rc).includes('secret'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function installed(lock, hidden) {
  const dir = mkdtempSync(join(tmpdir(), 'toolchain-'));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: lock }));
  if (hidden) {
    mkdirSync(join(dir, 'node_modules'));
    writeFileSync(join(dir, 'node_modules', '.package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: hidden }));
  }
  return dir;
}

test('the install matches the lockfile, or each difference is named', () => {
  const a = { version: '1.0.0', integrity: 'sha512-a' };
  const b = { version: '2.0.0', integrity: 'sha512-b' };
  const opt = { version: '3.0.0', integrity: 'sha512-c', optional: true };
  const lock = { '': {}, 'node_modules/a': a, 'node_modules/b': b, 'node_modules/opt': opt };
  const dirs = [];
  const check = (hidden) => {
    const d = installed(lock, hidden);
    dirs.push(d);
    return installProblems(d);
  };
  try {
    assert.deepEqual(check({ 'node_modules/a': a, 'node_modules/b': b }), [], 'an optional package absent is fine');
    assert.match(check(null)[0], /nothing is installed/);
    assert.deepEqual(check({ 'node_modules/a': a, 'node_modules/b': { ...b, version: '2.0.1' } }), ['node_modules/b is 2.0.1 installed, 2.0.0 locked']);
    assert.deepEqual(check({ 'node_modules/a': a, 'node_modules/b': { ...b, integrity: 'sha512-x' } }), ['node_modules/b is 2.0.0 installed, 2.0.0 locked']);
    assert.deepEqual(check({ 'node_modules/a': a }), ['node_modules/b 2.0.0 is locked but not installed']);
    assert.deepEqual(check({ 'node_modules/a': a, 'node_modules/b': b, 'node_modules/x': a }), ['node_modules/x is installed but not in the lockfile']);
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  }
});

test('the CLI passes this engine\'s own install and refuses what it should, printing the install command', () => {
  const clean = Object.fromEntries(Object.keys(process.env).filter((k) => /^PLAYWRIGHT_.*DOWNLOAD_HOST$/.test(k)).map((k) => [k, '']));
  const own = run([], clean);
  assert.equal(own.code, 0, own.out);
  assert.match(own.out, new RegExp(`toolchain: Node ${process.version} \\(${process.release.lts}, LTS\\), npm \\d+\\.\\d+\\.\\d+, .*installed as locked`));
  assert.equal(run(['--dir', SCRIPTS], clean).code, 0);

  const redirected = run(['--runtime-only'], { ...clean, PLAYWRIGHT_DOWNLOAD_HOST: 'https://mirror.example' });
  assert.equal(redirected.code, 2, redirected.out);
  assert.match(redirected.out, /PLAYWRIGHT_DOWNLOAD_HOST is set/);

  const dir = installed({ '': {}, 'node_modules/a': { version: '1.0.0', integrity: 'sha512-a' } }, null);
  try {
    const missing = run(['--dir', dir], clean);
    assert.equal(missing.code, 2, missing.out);
    assert.match(missing.out, /nothing is installed/);
    assert.match(missing.out, /ask first\): cd ".*" && npm ci --ignore-scripts/);
    assert.equal(run(['--dir', dir, '--runtime-only'], clean).code, 0, 'the runtime alone is fit');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- the browser manifest, and the project modes ---------------------------------------------

test('the browser hash covers every file of the folder, and each verdict is named', async () => {
  const { folderHash, platformKey, verifyBrowser } = await import('../lib/browsers.mjs');
  assert.equal(platformKey('darwin', 'arm64'), 'mac-arm64');
  assert.equal(platformKey('linux', 'x64'), 'linux64');
  const root = mkdtempSync(join(tmpdir(), 'browsers-'));
  try {
    const shell = join(root, 'chromium_headless_shell-1', 'chrome-headless-shell-mac-arm64');
    mkdirSync(join(shell, 'lib'), { recursive: true });
    writeFileSync(join(shell, 'chrome'), 'binary');
    writeFileSync(join(shell, 'lib', 'a.dylib'), 'library');
    const h = folderHash(shell);
    assert.equal(h.files, 2);
    const full = () => folderHash(shell, { links: true });
    assert.deepEqual(full(), h, 'with no link, the same');
    symlinkSync('a.dylib', join(shell, 'lib', 'b.dylib'));
    assert.deepEqual(folderHash(shell), h, 'a link is left out');
    const one = full();
    rmSync(join(shell, 'lib', 'b.dylib'));
    symlinkSync('../chrome', join(shell, 'lib', 'b.dylib'));
    assert.equal(one.files, 3);
    assert.notEqual(full().sha256, one.sha256, 'or counts by its target');
    rmSync(join(shell, 'lib', 'b.dylib'));
    // a name that spells out the paths it replaces
    renameSync(join(shell, 'lib', 'a.dylib'), join(shell, 'lib\\a.dylib'));
    assert.notEqual(full().sha256, h.sha256, 'a backslash in a name is not a folder');
    renameSync(join(shell, 'lib\\a.dylib'), join(shell, 'lib', 'a.dylib'));
    const sha = createHash('sha256').update('binary').digest('hex');
    const joined = join(shell, `chrome ${sha}\nlib`);
    renameSync(join(shell, 'lib'), joined);
    rmSync(join(shell, 'chrome'));
    assert.notDeepEqual(full(), h, 'a line break in a name does not pass for two files');
    renameSync(joined, join(shell, 'lib'));
    writeFileSync(join(shell, 'chrome'), 'binary');
    assert.deepEqual(full(), h);
    const manifest = (sha256, files = 2) => ({ 'chromium-headless-shell': { revision: '1', platforms: { 'mac-arm64': { files, sha256 } } } });
    assert.equal(verifyBrowser(root, manifest(h.sha256), 'mac-arm64').status, 'verified');
    writeFileSync(join(shell, 'lib', 'a.dylib'), 'a library someone changed');
    const changed = verifyBrowser(root, manifest(h.sha256), 'mac-arm64');
    assert.equal(changed.status, 'mismatch', 'a changed library, not only the binary, fails');
    assert.equal(verifyBrowser(root, manifest(h.sha256), 'linux64').status, 'missing');
    mkdirSync(join(root, 'chromium_headless_shell-1', 'chrome-headless-shell-linux64'));
    assert.equal(verifyBrowser(root, manifest(h.sha256), 'linux64').status, 'unrecorded');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the recorded browser is the pinned Playwright\'s, with a hash for at least one platform', async () => {
  const { MANIFEST } = await import('../lib/browsers.mjs');
  const m = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const pkg = JSON.parse(readFileSync(join(SCRIPTS, 'package.json'), 'utf8'));
  assert.equal(m.playwright, pkg.dependencies.playwright, 'browsers.json moves with playwright');
  const pinned = JSON.parse(readFileSync(join(SCRIPTS, 'node_modules/playwright-core/browsers.json'), 'utf8')).browsers.find((b) => b.name === 'chromium-headless-shell');
  assert.equal(m['chromium-headless-shell'].revision, pinned.revision);
  const platforms = Object.values(m['chromium-headless-shell'].platforms);
  assert.ok(platforms.length >= 1);
  for (const p of platforms) assert.match(p.sha256, /^[0-9a-f]{64}$/);
});

test('a project with no toolchain: exit 2, the install command printed; the modes do not mix', () => {
  const dir = mkdtempSync(join(tmpdir(), 'toolchain-project-'));
  const clean = Object.fromEntries(Object.keys(process.env).filter((k) => /^PLAYWRIGHT_.*DOWNLOAD_HOST$/.test(k)).map((k) => [k, '']));
  try {
    const r = run(['--project', dir], clean);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /no toolchain installed in this project/);
    assert.match(r.out, /ask first\): node ".*toolchain\.mjs" --install ".*"/);
    assert.equal(run(['--project', dir, '--install', dir], clean).code, 2);
    assert.equal(run(['--project', dir, '--runtime-only'], clean).code, 2);
    assert.equal(run(['--project', join(dir, 'nowhere')], clean).code, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the install keeps npm\'s cache, logs and update check inside the project', () => {
  const dir = mkdtempSync(join(tmpdir(), 'toolchain-install-'));
  const bin = join(dir, 'bin');
  const seen = join(dir, 'npm-env.txt');
  mkdirSync(bin);
  // A stand-in npm: reports a version the policy accepts, and records what `npm ci` was given.
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\nif [ "$1" = "--version" ]; then echo 11.19.0; exit 0; fi\nenv | grep '^npm_config_' > ${JSON.stringify(seen)}\nexit 1\n`, { mode: 0o755 });
  const project = join(dir, 'project');
  mkdirSync(project);
  const clean = Object.fromEntries(Object.keys(process.env).filter((k) => /^PLAYWRIGHT_.*DOWNLOAD_HOST$/.test(k)).map((k) => [k, '']));
  try {
    const r = run(['--install', project], { ...clean, PATH: `${bin}:${process.env.PATH}` });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /npm ci failed/);
    const env = Object.fromEntries(readFileSync(seen, 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    const home = join(project, '.mockup-engine');
    assert.ok(env.npm_config_cache?.startsWith(home), `cache: ${env.npm_config_cache}`);
    assert.ok(env.npm_config_logs_dir?.startsWith(home), `logs: ${env.npm_config_logs_dir}`);
    assert.equal(env.npm_config_update_notifier, 'false');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- a project's toolchain, known by its contents on this machine -----------------------------

const SHELL = shellFolder(chromium.executablePath().split(/[/\\]chromium-\d+[/\\]/)[0], JSON.parse(readFileSync(MANIFEST, 'utf8'))['chromium-headless-shell'].revision);
const NOT_OURS = 'the toolchain in this project is not one keel installed on this machine, or it changed since';

/**
 * A folder of its own: an empty project, a state folder, and on PATH an npm whose `ci` copies this
 * engine's packages, with a playwright whose install copies this machine's browser. BROWSER=changed
 * adds a byte to it, BROWSER=none copies nothing. That install first loads the real Playwright, and
 * leaves its NODE_OPTIONS in the file `browsed`. As npm does, `ci` installs at the root of a workspace that claims the
 * toolchain; NPM=wrong leaves it without npm's record of what it installed.
 */
function machine() {
  const dir = mkdtempSync(join(tmpdir(), 'toolchain-machine-'));
  const project = join(dir, 'acme-shop');
  const state = join(dir, 'state');
  const bin = join(dir, 'bin');
  for (const d of [project, state, bin]) mkdirSync(d);
  const to = `"$PLAYWRIGHT_BROWSERS_PATH/$(basename "$(dirname "$SHELL_DIR")")"`;
  writeFileSync(join(bin, 'playwright'), `#!/bin/sh\nnode node_modules/playwright/cli.js --version || exit 1\necho "$NODE_OPTIONS" > "$BIN/browsed"\n[ "$BROWSER" = none ] && exit 0\nmkdir -p ${to} && cp -R "$SHELL_DIR" ${to}/ || exit 1\n[ "$BROWSER" = changed ] && echo x >> ${to}/"$(basename "$SHELL_DIR")"/LICENSE.headless_shell\nexit 0\n`, { mode: 0o755 });
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\nif [ "$1" = "--version" ]; then echo 11.19.0; exit 0; fi\ncase "$*" in *--no-workspaces*) ;; *) [ -f ../../../package.json ] && cd ../../..;; esac\ncp -R "$MODULES" node_modules || exit 1\n[ "$NPM" = wrong ] && rm node_modules/.package-lock.json\nrm node_modules/.bin/playwright && cp "$BIN/playwright" node_modules/.bin/playwright\nmkdir -p "$npm_config_cache" && echo x > "$npm_config_cache/entry"\n`, { mode: 0o755 });
  const redirects = Object.fromEntries(Object.keys(process.env).filter((k) => /^PLAYWRIGHT_.*DOWNLOAD_HOST$/.test(k)).map((k) => [k, '']));
  const env = { ...redirects, PATH: `${bin}:${process.env.PATH}`, BIN: bin, MODULES: join(SCRIPTS, 'node_modules'), SHELL_DIR: SHELL, XDG_STATE_HOME: state };
  const records = join(state, 'keel', 'mockup-toolchains');
  return { dir, project, state, bin, records, T: join(project, '.mockup-engine', 'toolchain'), run: (args, more, script) => run(args, { ...env, ...more }, script) };
}
const listed = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
function refused(r, reason) {
  assert.equal(r.code, 2, r.out);
  assert.ok(r.out.includes(reason), r.out);
  assert.doesNotMatch(r.out, /^S=/m);
}

test('an install is recorded on the machine by its contents, and any change to it since is refused', { timeout: 300000 }, () => {
  const { dir, project, records, T, run: go } = machine();
  try {
    const i = go(['--install', project]);
    assert.equal(i.code, 0, i.out);
    assert.equal(existsSync(join(T, 'install.json')), false, 'no record in the project');
    // a build that scans the project for class names would read a cache of packages
    assert.equal(existsSync(join(project, '.mockup-engine', 'npm-cache')), false, 'no cache left');
    const [file, ...others] = listed(records);
    assert.match(file, /^[0-9a-f]{64}\.json$/);
    assert.deepEqual(others, []);
    const text = readFileSync(join(records, file), 'utf8');
    assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ['browser', 'files', 'fingerprint', 'installedAt', 'runtime']);
    assert.ok(!text.includes('acme-shop'), 'no project name');

    const passes = (p, why) => { const r = go(['--project', p]); assert.equal(r.code, 0, `${why}: ${r.out}`); assert.match(r.out, /^S=.*scripts$/m); };
    passes(project, 'as installed');
    writeFileSync(join(T, 'browsers', readdirSync(join(T, 'browsers')).find((n) => n.startsWith('chromium')), 'DEPENDENCIES_VALIDATED'), '');
    passes(project, 'after Playwright marks its first launch');
    const moved = join(dir, 'renamed');
    renameSync(project, moved);
    passes(moved, 'renamed');
    renameSync(moved, project);

    const changed = {
      'a script': join(T, 'scripts/check-config.mjs'),
      'a package file': join(T, 'scripts/node_modules/playwright/index.mjs'),
      'a browser file': join(T, 'browsers', dirname(SHELL).split('/').pop(), SHELL.split('/').pop(), 'LICENSE.headless_shell'),
    };
    for (const [what, path] of Object.entries(changed)) {
      const was = readFileSync(path);
      appendFileSync(path, '\n');
      refused(go(['--project', project]), NOT_OURS);
      writeFileSync(path, was);
      passes(project, `${what} put back`);
    }
    // the marker Playwright writes, as a link: its next launch would write through it
    const marker = join(T, 'browsers', dirname(SHELL).split('/').pop(), 'DEPENDENCIES_VALIDATED');
    rmSync(marker);
    symlinkSync(join(dir, 'anywhere'), marker);
    refused(go(['--project', project]), NOT_OURS);
    rmSync(marker);
    // a package folder folded into one odd name, so the import would find the project's own copy
    const pkg = join(T, 'scripts/node_modules/ajv-formats/package.json');
    renameSync(pkg, join(T, 'scripts/node_modules/ajv-formats\\package.json'));
    refused(go(['--project', project]), NOT_OURS);
    renameSync(join(T, 'scripts/node_modules/ajv-formats\\package.json'), pkg);
    // two files folded into one whose name spells out the line of the first
    const png = join(T, 'scripts/node_modules/pngjs');
    const [first, second] = [join(png, 'LICENSE'), join(png, 'README.md')];
    const odd = join(png, `LICENSE ${createHash('sha256').update(readFileSync(first)).digest('hex')}\nscripts`);
    const was = readFileSync(first);
    mkdirSync(join(odd, 'node_modules/pngjs'), { recursive: true });
    renameSync(second, join(odd, 'node_modules/pngjs/README.md'));
    rmSync(first);
    refused(go(['--project', project]), NOT_OURS);
    renameSync(join(odd, 'node_modules/pngjs/README.md'), second);
    rmSync(odd, { recursive: true });
    writeFileSync(first, was);
    passes(project, 'the two put back');
    const added = join(T, 'scripts/node_modules/extra');
    writeFileSync(added, '');
    refused(go(['--project', project]), NOT_OURS);
    rmSync(added);
    symlinkSync(join(dir, 'anywhere'), added);
    refused(go(['--project', project]), NOT_OURS);
    rmSync(added);
    const script = join(T, 'scripts/check-config.mjs');
    cpSync(script, join(dir, 'same.mjs'));
    rmSync(script);
    symlinkSync(join(dir, 'same.mjs'), script);
    refused(go(['--project', project]), NOT_OURS);
    rmSync(script);
    cpSync(join(dir, 'same.mjs'), script);
    passes(project, 'all put back');

    writeFileSync(join(T, 'browsers', dirname(SHELL).split('/').pop(), 'DEPENDENCIES_VALIDATED'), 'text');
    refused(go(['--project', project]), NOT_OURS);
    writeFileSync(join(T, 'browsers', dirname(SHELL).split('/').pop(), 'DEPENDENCIES_VALIDATED'), '');
    passes(project, 'the marker is empty again');

    writeFileSync(join(records, file), JSON.stringify({ ...JSON.parse(text), fingerprint: 'another' }));
    refused(go(['--project', project]), 'the toolchain installed here is from another engine version');
    // the engine the update brings, with a browser of another revision
    const next = join(dir, 'engine');
    cpSync(join(SCRIPTS, '..'), next, { recursive: true, filter: (f) => !/\/(node_modules|\.mockup-engine|browsers|test)$/.test(f) });
    writeFileSync(join(next, 'browsers.json'), readFileSync(MANIFEST, 'utf8').replace(/"revision": "\d+"/, '"revision": "9999"'));
    refused(go(['--project', project], {}, join(next, 'scripts/toolchain.mjs')), 'the toolchain installed here is from another engine version');

    writeFileSync(join(records, file), text.slice(0, 20));
    const cut = go(['--project', project]);
    refused(cut, NOT_OURS);
    assert.match(cut.out, /--install/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a toolchain the project brought itself is refused, whatever record it carries', { timeout: 300000 }, () => {
  const { dir, project, records, T, run: go } = machine();
  try {
    assert.equal(go(['--install', project]).code, 0);
    const [file] = listed(records);
    const record = readFileSync(join(records, file), 'utf8');
    rmSync(records, { recursive: true });
    writeFileSync(join(T, 'install.json'), record);
    const r = go(['--project', project]);
    refused(r, NOT_OURS);
    assert.match(r.out, /ask first\): node ".*toolchain\.mjs" --install ".*"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('neither mode goes through a symbolic link in the project, nor does npm\'s cache', { timeout: 300000 }, () => {
  const { dir, project, records, T, run: go } = machine();
  const elsewhere = join(dir, 'elsewhere');
  const home = join(project, '.mockup-engine');
  mkdirSync(join(elsewhere, 'toolchain'), { recursive: true });
  writeFileSync(join(elsewhere, 'toolchain', 'keep'), '');
  const untouched = () => assert.deepEqual(readdirSync(elsewhere, { recursive: true }).sort(), ['toolchain', join('toolchain', 'keep')]);
  try {
    symlinkSync(elsewhere, home);
    for (const mode of ['--install', '--project']) refused(go([mode, project]), `${home} is a symbolic link`);
    untouched();
    rmSync(home);
    mkdirSync(home);
    symlinkSync(join(elsewhere, 'toolchain'), T);
    for (const mode of ['--install', '--project']) refused(go([mode, project]), `${T} is a symbolic link`);
    untouched();
    assert.deepEqual(listed(records), []);
    rmSync(T);
    symlinkSync(join(elsewhere, 'toolchain'), join(home, 'npm-cache'));
    symlinkSync(join(elsewhere, 'toolchain'), join(home, 'npm-logs'));
    symlinkSync(join(elsewhere, 'made'), join(home, '.gitignore'));
    const i = go(['--install', project]);
    assert.equal(i.code, 0, i.out);
    untouched();
    assert.equal(lstatSync(join(home, 'npm-logs'), { throwIfNoEntry: false })?.isSymbolicLink() ?? false, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a browser that is not the one recorded, or did not arrive, leaves no record', { timeout: 300000 }, () => {
  const recorded = Boolean(JSON.parse(readFileSync(MANIFEST, 'utf8'))['chromium-headless-shell'].platforms[SHELL.split('chrome-headless-shell-').pop()]);
  const { dir, project, records, run: go } = machine();
  try {
    // where browsers.json has no hash for this platform, no browser can be told apart
    for (const [BROWSER, code] of [...(recorded ? [['changed', 1]] : []), ['none', 2]]) {
      const i = go(['--install', project], { BROWSER });
      assert.equal(i.code, code, i.out);
      assert.deepEqual(listed(records), [], BROWSER);
      refused(go(['--project', project]), NOT_OURS);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the project cannot claim the toolchain as an npm workspace, and nothing runs from an install not as locked', { timeout: 300000 }, () => {
  const { dir, project, bin, records, T, run: go } = machine();
  writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'acme-shop', private: true, workspaces: ['.mockup-engine/toolchain/scripts'] }));
  try {
    const i = go(['--install', project]);
    assert.equal(i.code, 0, i.out);
    assert.ok(existsSync(join(T, 'scripts/node_modules/playwright')));
    assert.equal(existsSync(join(project, 'node_modules')), false, 'the project is given no packages');
    rmSync(records, { recursive: true });
    rmSync(join(bin, 'browsed'));
    const wrong = go(['--install', project], { NPM: 'wrong' });
    refused(wrong, 'nothing is installed in');
    assert.equal(existsSync(join(bin, 'browsed')), false, 'its playwright is not run');
    assert.deepEqual(listed(records), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the record goes to $HOME/.local/state unless XDG_STATE_HOME is absolute; a folder that takes none stops the install first', { timeout: 300000 }, () => {
  const { dir, project, T, run: go } = machine();
  const home = join(dir, 'home');
  mkdirSync(home);
  try {
    const i = go(['--install', project], { XDG_STATE_HOME: 'state', HOME: home });
    assert.equal(i.code, 0, i.out);
    assert.equal(listed(join(home, '.local/state/keel/mockup-toolchains')).length, 1);
    assert.equal(go(['--project', project], { XDG_STATE_HOME: '', HOME: home }).code, 0);
    rmSync(T, { recursive: true });
    const shut = join(dir, 'shut');
    const records = join(shut, 'keel', 'mockup-toolchains');
    mkdirSync(shut);
    for (const make of [() => {}, () => mkdirSync(records, { recursive: true })]) { // it cannot be made, or takes no file
      make();
      const closed = existsSync(records) ? records : shut;
      chmodSync(closed, 0o500);
      refused(go(['--install', project], { XDG_STATE_HOME: shut }), `the install is recorded in ${records}, which cannot be written`);
      assert.equal(existsSync(T), false, 'before anything is installed');
      chmodSync(closed, 0o700);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every script that loads Playwright imports browsers-env.mjs first', () => {
  const loads = readdirSync(SCRIPTS, { recursive: true })
    .filter((f) => f.endsWith('.mjs') && !/^(node_modules|test|browsers|\.mockup-engine)\b/.test(f))
    .filter((f) => /(from|import)\s*\(?\s*'(playwright|@axe-core\/playwright)'/.test(readFileSync(join(SCRIPTS, f), 'utf8')));
  assert.ok(loads.length >= 8, loads.join(' '));
  for (const f of loads) assert.match(/^import .*$/m.exec(readFileSync(join(SCRIPTS, f), 'utf8'))[0], /^import '\.\/(lib\/)?browsers-env\.mjs'/, f);
});

test('a package the project holds is never loaded by the toolchain, in the install or in a check', { timeout: 300000 }, () => {
  const { dir, project, bin, T, run: go } = machine();
  const ran = join(dir, 'ran');
  // ws, inside Playwright, uses bufferutil where it finds one; node looks in every folder above
  const planted = join(project, 'node_modules', 'bufferutil');
  mkdirSync(planted, { recursive: true });
  writeFileSync(join(planted, 'index.js'), `require('fs').appendFileSync(${JSON.stringify(ran)}, process.argv[1] + '\\n');\n`);
  const node = (args, env) => spawnSync(process.execPath, args, { encoding: 'utf8', cwd: project, env: { ...process.env, ...env } });
  const loaded = () => (existsSync(ran) ? readFileSync(ran, 'utf8') : '');
  try {
    const i = go(['--install', project], { NODE_OPTIONS: '--no-warnings' });
    assert.equal(i.code, 0, i.out);
    assert.equal(loaded(), '', 'the install');
    assert.match(readFileSync(join(bin, 'browsed'), 'utf8'), /^--no-warnings --import=/, 'the options set are kept');
    for (const script of ['visual-diff', 'spill-check', 'check-behaviours', 'quality-check', 'staging-run', 'inventory', 'merge-shards']) {
      const r = node([join(T, 'scripts', `${script}.mjs`), '--help']);
      assert.equal(r.status, 0, `${script}: ${r.stderr}`);
      assert.equal(loaded(), '', script);
    }
    const linked = join(dir, 'linked');
    symlinkSync(project, linked);
    const kept = node([join(linked, '.mockup-engine/toolchain/scripts/spill-check.mjs'), '--help'], { NODE_PRESERVE_SYMLINKS: '1', NODE_PRESERVE_SYMLINKS_MAIN: '1' });
    assert.equal(kept.status, 0, kept.stderr);
    assert.equal(loaded(), '', 'with the links kept in its path');
    node([join(T, 'scripts/node_modules/playwright/cli.js'), '--version']);
    assert.match(loaded(), /cli\.js/, 'without the guard it is loaded, so the test can tell');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
