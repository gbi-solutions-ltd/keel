#!/usr/bin/env node
/**
 * scaffold.mjs: start a mockup: copy the starter, the modules the client opted into and the chosen
 * preview into the mockup folder, so the build starts from files that already fit together.
 *
 *   node scaffold.mjs --mockup <dir>
 *
 * Run it once, after the intake and before the first screen. What it does follows from
 * <dir>/mockup.config.json, which the intake wrote:
 *   - the starter (templates/mockup-starter/), every file;
 *   - each module in `modules` (templates/modules/README.md, steps 1 to 4): its files, its blocks of
 *     components.css (one per component, where two modules share one), its fixture keys, its screens,
 *     and its entries in index.html and in project.direction.keyScreens;
 *   - from previews/<project.direction.recipe>/: assets/tokens.css, components/AppLayout.js and
 *     assets/fonts/, in place of the starter's.
 * The config keeps every key the intake wrote and gains the starter's others. With no config, the
 * starter alone, named after the folder. Then it prints what is left to do by hand.
 *
 * It overwrites nothing. Exit 0 when written. Exit 2, with nothing written, when a file it would
 * write is already there (docs/, previews/, .gitignore and the config aside), the config already
 * lists screens, is not a JSON object or names an unknown module, and on a bad argument, a symbolic
 * link that leads out of the mockup (openMockup, lib/fixtures.mjs) or a crash.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli, usageError } from './lib/args.mjs';
import { RECIPES } from './lib/direction-lists.mjs';
import { openMockup } from './lib/fixtures.mjs';
import { isConfigObject } from './lib/project.mjs';

const TEMPLATES = fileURLToPath(new URL('../templates', import.meta.url));
const STARTER = join(TEMPLATES, 'mockup-starter');
const MODULES = join(TEMPLATES, 'modules');

const cannot = (...lines) => {
  for (const l of lines) console.error(`scaffold: ${l}`);
  process.exit(2);
};
const filesIn = (dir) => readdirSync(dir, { recursive: true }).filter((f) => statSync(join(dir, f)).isFile());
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const { values: flags } = cli('scaffold');
if (!flags.mockup) usageError('scaffold', '--mockup is required');
const dir = openMockup('scaffold', flags.mockup);

const configFile = join(dir, 'mockup.config.json');
let intake = {};
if (existsSync(configFile)) {
  try { intake = readJson(configFile); } catch (e) { cannot(`${configFile} is not valid JSON: ${e.message}`); }
  if (!isConfigObject(intake)) cannot(`${configFile} is not a JSON object`);
}
if (intake.screens?.length) cannot(`${configFile} already lists screens: this mockup is started. Add a module by ${join(MODULES, 'README.md')}`);
const known = readdirSync(MODULES, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
const modules = intake.modules ?? [];
for (const m of modules) if (!known.includes(m)) cannot(`modules: ${JSON.stringify(m)} is not a module: one of ${known.join(', ')}`);

// What is copied as it is: destination -> source. A later one replaces an earlier one: a component
// two modules share is one file, and the preview's shell and tokens are the client's pick.
const MERGED = ['mockup.config.json', 'README.md', 'components.css', 'fixtures.js', 'screens.json'];
const copies = new Map();
for (const from of [STARTER, ...modules.map((m) => join(MODULES, m))]) {
  for (const f of filesIn(from)) if (!MERGED.includes(f)) copies.set(f, join(from, f));
}
const direction = intake.project?.direction;
const preview = RECIPES.includes(direction?.recipe) && join(dir, 'previews', direction.recipe);
if (preview && existsSync(preview)) {
  for (const f of filesIn(preview)) {
    if (['assets/tokens.css', 'components/AppLayout.js'].includes(f) || f.startsWith('assets/fonts/')) copies.set(f, join(preview, f));
  }
}
if (existsSync(join(dir, '.gitignore'))) copies.delete('.gitignore');
const there = [...copies.keys()].filter((f) => existsSync(join(dir, f)));
if (there.length) cannot(...there.slice(0, 10).map((f) => `${f} is already there`), 'nothing was written: a new mockup starts in a folder with no screens of its own');

const starter = readJson(join(STARTER, 'mockup.config.json'));
let css = readFileSync(join(STARTER, 'assets/components.css'), 'utf8').trimEnd();
let fixtures = readFileSync(join(STARTER, 'data/fixtures.js'), 'utf8');
let index = readFileSync(join(STARTER, 'index.html'), 'utf8');
const screens = [...starter.screens];
const blocks = new Set();
for (const m of modules) {
  const own = readJson(join(MODULES, m, 'screens.json'));
  screens.push(...own);
  // The first part is the file's own heading comment
  for (const block of readFileSync(join(MODULES, m, 'components.css'), 'utf8').split(/^(?=\/\* [A-Z]\w+ \*\/$)/m).slice(1)) {
    const name = block.split(' ')[1];
    if (!blocks.has(name)) css += `\n\n${block.trimEnd()}`;
    blocks.add(name);
  }
  const keys = join(MODULES, m, 'fixtures.js');
  if (existsSync(keys)) fixtures = fixtures.replace(/\n\};\s*$/, () => `,\n${readFileSync(keys, 'utf8').replace(/^\/\/.*\n/, '').trimEnd().replace(/,$/, '')}\n};\n`);
  // A screen reached by steps has no address of its own
  const items = own.filter((s) => !s.steps).map((s) => {
    const at = (query) => `${s.page}${query ? `${s.page.includes('?') ? '&' : '?'}${query}` : ''}`;
    const link = (label, query) => `<a href="${at([s.role && `as=${s.role}`, query].filter(Boolean).join('&'))}">${label}</a>`;
    return `      <li>${[link(s.name), ...(s.states ?? []).filter((st) => st !== 'default').map((st) => link(st, `state=${st}`))].join(' |\n        ')}</li>\n`;
  });
  index = index.replace('    <h2>Roles</h2>', () => `    <h2>${m}</h2>\n    <ul>\n${items.join('')}    </ul>\n    <h2>Roles</h2>`);
}
const config = { ...starter, name: basename(dir), ...intake, screens };
const moduleScreens = screens.slice(starter.screens.length).map((s) => s.name);
if (direction && moduleScreens.length) {
  config.project = { ...intake.project, direction: { ...direction, keyScreens: [...new Set([...(direction.keyScreens ?? []), ...moduleScreens])] } };
}

for (const [f, from] of copies) {
  mkdirSync(dirname(join(dir, f)), { recursive: true });
  cpSync(from, join(dir, f));
}
writeFileSync(join(dir, 'assets/components.css'), `${css}\n`);
writeFileSync(join(dir, 'data/fixtures.js'), fixtures);
writeFileSync(join(dir, 'index.html'), index);
writeFileSync(configFile, `${JSON.stringify(config, null, 2)}\n`);

console.log(`scaffold: ${dir}: ${copies.size + 1} files, ${screens.length} screens; modules: ${modules.join(', ') || 'none'}`);
console.log('left to do by hand:');
if (preview && !existsSync(preview)) console.log(`  the direction: previews/${direction.recipe}/ is not there, so the tokens and the shell are the starter's`);
console.log('  the client\'s own screens in place of the samples, in pages/, data/fixtures.js, index.html and mockup.config.json');
if (direction) console.log('  project.direction.keyScreens: the main screen and the screens the brief names first');
if (modules.length) {
  console.log(`  each module: its permissions on the roles, its shell changes, its text through MK.t (${join(MODULES, 'README.md')}, steps 5 to 7):`);
  for (const m of modules) console.log(`    ${join(MODULES, m, 'README.md')}`);
}
