/**
 * sheets.mjs: what a mockup may hand to an app's stylesheet build. The build opens what a url(), an
 * image-set() or an @import names, runs what Tailwind's @plugin and @config name, and makes CSS of
 * any class it finds in a scanned file. So a sheet copied into an app names nothing that is not
 * copied with it, and no text holds a class that does (ADR-0025).
 *
 * Builds do not agree on where a rule, a comment or a function's name starts, so a sheet is not
 * searched: it is cut into plain tokens, each construct is on a list here, and what is on none is
 * refused with its line. Builds also write names together that stood apart, in more ways than are known
 * here. So a part of a path that leaves its folder is refused wherever it stands, and a url() made
 * in a way this file does not know has nothing to open.
 */
import { isUtf8 } from 'node:buffer';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The sheets an app is given, in assets/. */
export const CSS_FILES = ['tokens.css', 'base.css', 'components.css', 'tailwind.css'];

const STRING = String.raw`(?:"(?:[^"\\\n\r\f]|\\(?:\r\n|[^]))*"|'(?:[^'\\\n\r\f]|\\(?:\r\n|[^]))*')`;
const SP = String.raw`[ \t\r\n]*`;
const URL = String.raw`url\(${SP}(?:(?:${STRING}|[^\s"'()]+)${SP})?\)`;
const TYPE = String.raw`type\(${SP}(?:"[\w/+.-]*"|'[\w/+.-]*')${SP}\)`;
// Plain spaces and a digit first: Vite and Tailwind see no size otherwise, and cut the name before it
const SET_ITEM = String.raw`(?:${URL}|${STRING})(?: +(?:\d[\d.]*(?:x|dppx|dpi|dpcm)|${TYPE}))*`;
// An escape only where a class or a custom property needs one, and none that a * makes a comment of
const WORD = String.raw`(?:[\w-]|[^\x00-\xa0\u1680\u2000-\u200f\u2028-\u202f\u205f\u2060\u3000\ufeff]|\\[:./[\]%@!#,&>+~=|$?](?!\*)|\\3\d ?)+`;
const TOKEN = new RegExp([
  String.raw`(?<comment>/\*[^]*?\*/)`,
  String.raw`(?<space>[ \t\r\n]+)`,
  String.raw`(?<url>${URL})`,
  String.raw`(?<set>(?:-webkit-)?image-set\(${SP}${SET_ITEM}(?:${SP},${SP}${SET_ITEM})*${SP}\))`,
  String.raw`(?<string>${STRING})`,
  String.raw`(?<at>@-?[a-z][a-z-]*(?=[\s({;]|/\*|$))`,
  String.raw`(?<word>${WORD})`,
  String.raw`(?<mark><(?!!)|/(?!\*)|\.(?=[\w\\-]|[^\x00-\x7f])|[(){}[\];:,+>~*=|^$%&!#@]|(?<=[uU]\+[\da-fA-F?]{0,5})\?(?=[?,;}\s]|$))`,
].join('|'), 'y');
// At-rules that name no file, by any build
const PLAIN_RULES = new Set(`media supports container layer font-face keyframes -webkit-keyframes -moz-keyframes
  -o-keyframes page property counter-style font-feature-values font-palette-values styleset stylistic
  swash ornaments annotation character-variant view-transition starting-style scope position-try
  namespace charset color-profile -ms-viewport theme utility variant custom-variant slot apply`.split(/\s+/));

const FONT_OR_IMAGE = /\.(woff2?|ttf|otf|eot|svg|png|jpe?g|gif|webp|avif|ico|cur)$/i;
// A package and no path in it, for the app may be a package that holds the mockup; a sheet may be
// one file at a package's top
const PACKAGE = /^(?!.*\.\.)(@[a-z0-9-][\w.-]*\/)?[a-z0-9][\w.-]*$/i;
const SHEET = /^(?!.*\.\.)(\.\/([\w-][\w.-]*\/)*[\w-][\w.-]*|(@[a-z0-9-][\w.-]*\/)?[a-z0-9][\w.-]*(\/[\w-][\w.-]*\.css)?|tailwindcss\/(theme|preflight|utilities))$/i;
const NAME = String.raw`[\p{L}\p{N}_](?:[\p{L}\p{M}\p{N}_@.+,= -]|%20)*`;
// No / after a comma or a space, where a build may cut a list: what is left would be a path from the root
const PATH = new RegExp(String.raw`^(?!.*(?:\.\.|[ ,]/))(?:\./)?(${NAME}(?:/${NAME})*)(?:\?[\w.=&-]*)?(?:#[\w-]*)?$`, 'u');
// A brace holds plain names alone: Tailwind writes them out before it looks for the folder, and .{.,x}
// is a .. then
const SCANNED = /^\.\.\/(components|pages)(\/([\w@*-]|\{[\w-]+(,[\w-]+)*\})([\w@.*-]|\{[\w-]+(,[\w-]+)*\})*)*\/?$/;
// Tailwind passes over a picture in a folder it scans, but not where a pattern's last part may name it
const KIND = String.raw`(?!(?:woff2?|ttf|otf|eot|png|jpe?g|gif|webp|avif|ico|cur)\b)\w+`;
const NO_PICTURE = new RegExp(String.raw`/(?:[^/.*]+|\*\*(?:/\*)?|[^/]*\.(?:${KIND}|\{${KIND}(?:,${KIND})*\}))/?$`, 'i');
const scanProblem = (path) => (!SCANNED.test(path) ? 'scans something other than ../components and ../pages' : NO_PICTURE.test(path) ? null : 'may scan a picture: name a folder, or end in **/* or the files\' extension, as *.vue');
// In lower case and with no part that is .. (14..32 is honest), for a build that does not take it as an
// address takes it as a path, and so an @import needs its https: Tailwind opens //etc/x.css as a file
const REMOTE = /^(https?:)?\/\/(?!.*(\/\*|,\/|\.\.(?!\w)|%2[1eE]|%7[eE]))\w[^\s!~\\"'()]*$/;
const REMOTE_SHEET = new RegExp(REMOTE.source.replace(')?', ')'));
const DATA = /^data:[\w.+-]+\/[\w.+-]+[;,](?!.*%(?:21|7[eE]))[^!~\\]*$/;
// What a build follows in one: a url() of anything but an id, and quotes do not hide it
const DATA_NAMES = /\/\*|\.\.\/|\(\s*["']?\/|image-set\(|url\((?!(?:["']|%2[27])?(?:#|%23))/i;
// What a build may take for CSS where it stands in a string
const LIKE_CSS = /\/\*|\*\/|url\(|image-set\(|@(import|plugin|config|reference|value|source)\b/i;
// A part of a path that leaves its folder, once escapes are undone: no honest value has one
const LEAVES = /\.\.|\.\/|%(?:2[1ef]|5c|7e)/i;
const LEAVES_IN_STRING = /\.\.[/\\]|%(?:2[1ef]|5c|7e)|(?<![\w.-])file:(?! |$)/i;
// The same in a class, where a value may stand in a function's bracket and be written beside another
const LEAVES_IN_CLASS = /\.[/\\]|%(?:2[1ef]|5c|7e)|[(,]\s*(?:["']\s*)?(?:[/\\]|file:)[^\s"']|(?<![\w.-])file:(?![ "'])/i;
const ROOTED = /^\s*[/\\]\S/;
// css-loader drops all before the last ~ or !, and looks for the rest among packages and in the app
const MODULE = /~[-_]*[a-z]|[~!][^\s~!]*[./\\]\w/i;
const leavesFolder = (text) => LEAVES_IN_STRING.test(text) || MODULE.test(text);
// A path in a bracket or in quotes in a comment: it comes out when a build does not see the comment
// start. Prose names a path outside both
const FIRST_IN_COMMENT = /\(\s*([^\s"'()]+)|(?<=[(,\s])["']\s*(\S+)/g;
// Tailwind takes a comment in a custom property for a part of its value, brackets and quotes too
const WORDS_IN_COMMENT = /^\/\*!?(?![^]*(?:url|image-set))(?:[\s\w:+#.%-]|[^\x00-\x7f])*\*\/$/i;
// Tailwind up to 4.2.2 gives a shadow its colour by a replacement, where each of these is text beside it
const BESIDE_IT = /\$[$&'`]/;

// What may stand beside the source() of Tailwind's own sheet, a layer first. Tailwind cuts it at plain
// spaces: it sees no other source(), and then scans the whole app
const BESIDE = String.raw`(?: +(?:theme\([a-z]+(?: [a-z]+)*\)|prefix\(\w+\)|important))*`;
const SOURCE = new RegExp(`^(?: +layer(?:\\([\\w.-]+\\))?)?${BESIDE} +source\\((none|${STRING})\\)${BESIDE}\\s*$`);

/** Problems named in one file: enough to act on, and each costs a look back for its line. */
const MOST = 20;
/** The longest word: what is before a bracket is searched for a name at each one. */
const LONGEST = 1000;
/** The longest name a class may call. */
const LONGEST_CALL = 100;

const JOINED = 'is joined by Tailwind to what the function before it gives';
const OPENS = 'holds the name of a function that opens a file, and Tailwind may write it before a bracket here';
const REPLACED = 'holds a $ that a build may take as written as what stands beside it: leave out a $ before $, &, a quote or a backtick';
const PART = 'holds a part of a path that leaves its folder, such as ../ or /x/y, %2f, file: or a ~ or a ! with no space after it';
/** The at-rules whose string is a path, and is read as one. */
const NAMING = /^(import|reference|plugin|config|source)$/;

/** The functions where Tailwind may write a value, so that it stands beside what is next to them. */
const SWAPPED = /(theme|color-mix|var|--[\w-]+)$/i;

const inside = (string) => string.slice(1, -1);
/** Whether text with no space in it holds a path from the disk's root, of two parts at least. */
const rooted = (text) => /[/\\.][a-z_~]/i.test(text.match(/(?<!\w)[/\\]+([^]*)/)?.[1] ?? '');
/** The text with its escapes undone, as an optimiser writes it. */
const plain = (text) => text.replace(/\\(?:([\da-f]{1,6})(?:\r\n|[ \t\r\n\f])?|(\r\n|[^]))/gi, (all, hex, one) => (hex ? String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)) : /[\r\n\f]/.test(one) ? '' : one));
const urlOf = (token) => { const s = token.slice(token.indexOf('(') + 1, -1).trim(); return /^["']/.test(s) ? inside(s) : s; };

const ALL_TEXT = 'has no source(none) that Tailwind sees, so it makes CSS of all the text in the app';

/** Why a url() or an image-set() cannot name this path, or null; and the file it names, if any. */
function imageAt(path) {
  if (path === '' || /^#[\w-]*$/.test(path) || REMOTE.test(path)) return {};
  const data = path.replace(/\\\r?\n/g, '');
  if (DATA.test(data) && !DATA_NAMES.test(data)) return {};
  const file = path.match(PATH)?.[1].replaceAll('%20', ' ');
  if (!file) return { why: 'is not a plain path to a file in assets/ (letters, digits and _ @ - . + , = or a space, with no ..)' };
  if (/(^|\/)node_modules\//i.test(file)) return { why: 'is in a folder that no check reads: put it in another' };
  return FONT_OR_IMAGE.test(file) ? { file } : { why: 'is not a font or an image: only those are copied beside a sheet' };
}

/** Why an at-rule's text, from its name to its end, cannot go to an app, or null; folders as in sheetPaths. */
function ruleProblem(name, text, folders) {
  const only = text.match(new RegExp(`^\\s+(${STRING})\\s*$`))?.[1];
  const near = (path) => (folders.includes(path.split('/')[0].toLowerCase()) ? 'names a folder the mockup is in, and an app may look there before it looks for a package' : null);
  const sheet = (path) => (REMOTE_SHEET.test(path) || (SHEET.test(path) && !FONT_OR_IMAGE.test(path)) ? near(path) : 'does not name a stylesheet beside it or a package');
  if (name === 'plugin' || name === 'config') return only && PACKAGE.test(inside(only)) && !FONT_OR_IMAGE.test(inside(only)) ? near(inside(only)) : "is not the name of a package in quotes, with no path in it, and the app's build would run it";
  if (name === 'reference') return only ? sheet(inside(only)) : 'does not name one stylesheet in quotes';
  if (name === 'import') {
    const [all, string, url] = text.match(new RegExp(`^\\s+(?:(${STRING})|(${URL}))`)) ?? [];
    if (!all) return 'does not start with a path in quotes or a url()';
    const path = string ? inside(string) : urlOf(url);
    const rest = text.slice(all.length);
    if (/^tailwindcss(?!\/(theme|preflight)(\.css)?$)(\/|$)/i.test(path)) {
      const from = string && rest.match(SOURCE)?.[1];
      if (!from) return `${ALL_TEXT}: only a layer first, theme(), prefix() and important may be beside it, with plain spaces between`;
      const why = from !== 'none' && scanProblem(inside(from));
      if (why) return why;
    } else if (/["']|url\(|source\(/.test(rest)) return 'names more than one file';
    return sheet(path);
  }
  if (name === 'source') {
    const [, not, dir, list] = text.match(new RegExp(`^\\s+(not\\s+)?(?:(${STRING})|inline\\(\\s*(${STRING})\\s*\\))\\s*$`)) ?? [];
    if (list) return /["'()\\*]/.test(inside(list)) ? 'lists a class with a bracket, a quote, an escape or a * in it' : null;
    return not ? null : scanProblem(inside(dir ?? "''"));
  }
  if (name === 'tailwind') return /^ +(?:base|components|variants|utilities +source\(none\))\s*$/.test(text) ? null : ALL_TEXT;
  return PLAIN_RULES.has(name) ? null : 'is not an at-rule on the list of those that name no file (lib/sheets.mjs)';
}

/**
 * { problems, files, css }: why the sheet cannot be handed to an app, one line each; the files its
 * url()s and image-set()s name, each { ref, path }, the path from assets/; and the sheet to hand
 * over, where each of those starts with ./, for a build that finds no file by a path without it looks
 * among packages. It stops at the first thing it cannot read, for nothing after that is sure, and at
 * MOST problems. folders: foldersOf the mockup the sheet is in.
 */
export function sheetPaths(name, css, folders = []) {
  const problems = [];
  const files = new Map();
  const bare = [0]; // where a file is named without ./
  let at = css.startsWith('\ufeff') ? 1 : 0;
  const bad = (what, why, from = at) => { problems.push(`${name}:${css.slice(0, from).split('\n').length}: ${what} ${why}`); };
  const short = (s) => { const one = s.replace(/\s+/g, ' ').trim(); return one.length > 80 ? `${one.slice(0, 77)}...` : one; };
  const image = (what, ref, from) => {
    const { why, file } = imageAt(ref);
    if (why) bad(what, why);
    else if (file && !ref.startsWith('./')) bare.push(css.indexOf(ref, from));
    if (file && !files.has(file)) files.set(file, { ref, path: file });
  };

  const open = []; // each bracket not yet closed: { mark, fn, at, run, swaps, selects }, swaps for one where Tailwind writes a value, selects for one in a selector()
  let rule = null; // the at-rule whose text is being read: { name, text, at }
  let starts = true; // at the start of a statement
  let first = ''; // the statement's first token
  let run = ''; // what stands before a bracket with nothing between: a build may take all of it for a function's name
  let word = ''; // the last word, with at most spaces and comments since
  let joins = ''; // what the next word would be joined to: '' for nothing, or why that is refused
  let before = ''; // the last token but a space or a comment
  let beside = ''; // the same when no space came since, for a build drops a comment between two
  let touches = false; // since a theme() or a --value() with nothing between: Tailwind writes a value there, and a build takes it and the rest for a function's name
  let path = ''; // the last character when no space came since: a . or a % is part of a path with the next token
  let whole = ''; // all since the last space, bracket or string
  let held = ''; // a string in an attribute or a mark that stands in a path, both honest if a { shows that it was a selector
  let last = false; // after an !important, where Tailwind cuts a value: what was to be closed after it stays open
  let closed = ''; // the function the last bracket closed
  let gives = false; // right after a --value() or a --modifier(), where Tailwind writes what a class holds
  // No build opens a path in a selector. Most at-rules hold none, and a style() or a (a: b) in one is a value
  const hold = (text) => {
    if (!rule || rule.name === 'scope' || (rule.name === 'custom-variant' && !rule.text.includes('@')) || open.at(-1)?.selects) held = short(text);
    else bad(short(text), PART);
  };
  const endWhole = () => {
    const text = plain(whole);
    if (rooted(text)) bad(short(whole), PART);
    else if (MODULE.test(text) && rule?.name !== 'apply') hold(whole);
    whole = '';
  };
  const endRule = () => {
    if (!rule) return;
    const why = ruleProblem(rule.name, rule.text, folders) ?? (classProblems('', rule.text, { named: APPLIED }).length ? 'holds a class that names a file, or calls what is not on the list of functions that name none (lib/sheets.mjs): write it as CSS' : null);
    if (why) bad(`@${rule.name}${short(` ${rule.text}`) && ` ${short(rule.text)}`}`, why, rule.at);
    rule = null;
  };

  while (at < css.length && problems.length < MOST) {
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(css);
    const t = m?.[0];
    const g = m?.groups;
    if (g?.word && t.length > LONGEST) { bad(`"${short(css.slice(at, at + 40))}"`, 'is in a word too long to be read'); return { problems, files: [] }; }
    if (!t || (t === '@' && rule?.name !== 'apply')) { bad(`"${short(css.slice(at, at + 40))}"`, 'is not CSS that every build reads alike'); return { problems, files: [] }; }
    if (g.comment) {
      if (!starts && first.startsWith('--')) { if (!WORDS_IN_COMMENT.test(t)) bad(short(t), 'is a comment in a custom property, where Tailwind reads it as a value: move it out'); }
      else if (!starts && /url|image-set/i.test(t)) bad(short(t), 'is a comment inside a rule, and a build follows a url() there: move it out');
      if ([...plain(t).matchAll(FIRST_IN_COMMENT)].some(([, inBracket, path = inBracket]) => leavesFolder(path) || ROOTED.test(path))) bad(short(t), 'is a comment with a path in a bracket or in quotes, and a build that does not see it start follows that: take it out');
      if (/\\\*\/$/.test(t)) bad(short(t), 'does not end for every build: no backslash stands before its */');
      if (/@(plugin|config)\s*["']/.test(t)) bad(short(t), 'is a comment that runs a script for a build that ends one elsewhere: take it out');
      if (/[#@]\s*sourceMappingURL=(?![\w.-]+\s*\*\/$)/.test(t)) bad(short(t), 'names a source map that is not beside the sheet');
      if (run) joins = 'is joined to what is before the comment by some builds';
      at += t.length;
      continue;
    }
    if (g.space) { endWhole(); run = ''; path = ''; joins = ''; beside = ''; touches = false; gives = false; if (rule) rule.text += t; at += t.length; continue; }
    if (gives && /^[*/]$/.test(t)) bad(`)${short(css.slice(at, at + 40))}`, 'touches what the function before it gives: put a space between');
    const top = open.at(-1);
    // no name ends in var, and Lightning CSS writes var(--a)var(--b) for a light-dark(). Optimisers write
    // translate(1px)rotate(1deg) too, and no colour makes a name that opens a file with one on the list
    const call = g.word && css[at + t.length] === '(' ? t.toLowerCase() : '';
    const apart = call === 'var' ? !/color-mix$/i.test(top?.fn) : closed?.startsWith('@') ? /^(and|or)$/i.test(t) : joins === JOINED && !SWAPPED.test(closed) && !SWAPPED.test(call) && (FUNCTIONS.has(call) || call === 'tech');
    if (joins && !apart && (g.word || g.url || g.set || g.at || t === '(')) bad(short(css.slice(at, at + 40)), joins);
    else if (touches && (g.url || g.set || t === '(')) bad(short(css.slice(at, at + 40)), JOINED);
    joins = '';
    gives = false;
    // Tailwind writes a value where theme() or --value() stood, so none may make a comment mark with
    // its neighbour. A * starts or ends a part of a selector honestly: :not(*), ::before
    const theme = /theme$/.test(open.at(-1)?.fn);
    const swapped = /(theme|color-mix|var)$/.test(open.at(-1)?.fn);
    if ((t === '/' && /^[(,:[{;]?$/.test(before)) || (t === '*' && (before === ':' || (swapped && /^[(,]$/.test(before))))) bad(short(css.slice(at, at + 40)), 'starts a value, and may make a comment mark with what is before it');
    // and one that gives nothing brings together what is on each side of it
    if ((theme && before === ',' && t === ')') || (before === ':' && /^[;}]$/.test(t) && open.at(-1)?.fn === 'theme {')) bad(`${before}${t}`, 'may give nothing, and what is on each side of it may be a comment mark then');
    if ((before === '/' && /^[;}),]$/.test(t)) || (before === '*' && (/^[;}]$/.test(t) || (swapped && /^[,)]$/.test(t))))) bad(`${before}${t}`, 'ends a value, and may make a comment mark with what is after it');
    if (/^(\*\/|\/\*)$/.test(beside + t)) bad(short(css.slice(at, at + 40)), `makes a comment mark with the ${beside} before it`);
    if (/^[*/]$/.test(beside) && /^--(value|modifier)$/.test(t)) bad(short(css.slice(at, at + 40)), `touches the ${beside} before it: put a space between`);
    if ((last && !/^[;}]$/.test(t)) || /!important/i.test(t)) bad(short(css.slice(at, at + 40)), 'has an !important before its end, and Tailwind drops what follows one');
    last = beside === '!' && /^important/i.test(t);
    if (g.string ? top?.swaps && BESIDE_IT.test(t) : /\$$/.test(t) && BESIDE_IT.test(css.slice(at + t.length - 1, at + t.length + 1))) bad(short(css.slice(at, at + 40)), REPLACED);
    const prior = before;
    if (!/^_+$/.test(t)) before = t; // in a class _ is a space
    beside = t;
    if (!g.string) {
      path = g.url || g.set ? '' : path + t;
      if (LEAVES.test(plain(path))) bad(short(css.slice(at, at + 40)), PART);
      path = path.slice(-1);
    } else if (!NAMING.test(rule?.name)) {
      const text = plain(inside(t));
      const leaves = leavesFolder(text) || (/^[(,]$/.test(prior) && ROOTED.test(text)) || text.split(/["'(),]/).some((part) => rooted(part.match(/^\s*([/\\]\S*)?/)[1] ?? ''));
      if (leaves && top?.mark === '[' && prior === '=') hold(t);
      else if (leaves) bad(short(t), PART);
    }
    if (g.string || g.url || g.set || /^[(){};]$/.test(t)) endWhole();
    else whole += t;
    if (/^[;}]$/.test(t) && held && rule?.name !== 'custom-variant') bad(held, PART);
    if (/^[;{}]$/.test(t)) held = '';
    if (css[at + t.length] === ':' && /^file$/i.test(t) && !/^[.#]$/.test(prior) && rule?.name !== 'apply') bad(short(css.slice(at, at + 40)), PART);
    if (g.at && !(rule?.name === 'apply' || (rule?.name === 'custom-variant' && /^@(media|supports|container)$/.test(t)))) {
      if (!starts) bad(t, 'is not at the start of a rule');
      endRule();
      rule = { name: t.slice(1), text: '', at };
    } else if (rule && !/^[;{}]$/.test(t)) rule.text += t;
    if (g.url && rule?.name !== 'import') image(short(t), urlOf(t), at);
    if (g.set) {
      const what = short(t);
      if (/data:/.test(t)) bad(what, 'has data in it, which a build may cut into names');
      for (const { 0: item, index } of t.matchAll(new RegExp(`${TYPE}|${URL}|${STRING}`, 'g'))) {
        if (item.startsWith('type(')) continue;
        const ref = item.startsWith('url(') ? urlOf(item) : inside(item);
        if (ref.includes(')')) bad(what, 'has a bracket in a name');
        else image(what, ref, at + index);
        if (/[ ,]/.test(ref) && !/^data:/i.test(ref)) bad(what, 'has a comma or a space in a name, where a build may cut it: write a space as %20');
      }
    }
    // an @source holds **/ honestly, and is refused below for anything but a folder
    if (g.string && rule?.name !== 'source' && LIKE_CSS.test(plain(t))) bad(short(t), 'holds what a build may take for CSS');
    if (g.string && /^from$/i.test(word)) bad(`from ${short(t)}`, 'names a sheet, and a build of CSS modules follows it');
    if (g.word && /^_*composes$/i.test(t)) bad(t, 'does nothing in a mockup, and a build of CSS modules follows it');
    if (g.word && top?.swaps && rule?.name !== 'keyframes' && /^(?!--).*(url|image-set)/i.test(t)) bad(t, OPENS);
    if (g.word === '--' && css[at + 2] === '>') bad('-->', 'is not CSS that every build reads alike');

    if (starts) first = t;
    if (t === '(' || t === '[' || t === '{') {
      if (t === '{' && /[([]/.test(open.at(-1)?.mark)) { bad(t, 'is inside a ( or a [ that is not closed'); return { problems, files: [] }; }
      if (t === '{' && top?.fn === 'plugin {') { bad('@plugin', 'has a block in it, and Tailwind takes plain options only', top.at); return { problems, files: [] }; }
      if (t === '{' && first.startsWith('--')) bad(first, 'is a block in a custom property, where builds do not agree on what is a comment');
      const fn = t === '(' ? run || word : t === '{' && rule ? `${rule.name} {` : '';
      const scans = fn === 'source' && ['import', 'tailwind'].includes(rule?.name);
      if (/url|image-set|^import$|^src$|^source$/i.test(run ? fn : /^url$/i.test(fn) ? fn : '') && !scans) bad(`${short(fn)}(`, 'is not a url() or an image-set() in the plain form: url("img/x.png"), image-set(url("img/x.png") 1x)');
      open.push({ mark: t, fn, at, run, swaps: top?.swaps || SWAPPED.test(fn) || fn === 'theme {', selects: top?.selects || fn === 'selector' });
    } else if (t === ')' || t === ']' || t === '}') {
      const from = open.pop();
      closed = from?.fn;
      if (`${from?.mark}${t}` !== { ')': '()', ']': '[]', '}': '{}' }[t]) { bad(t, 'closes nothing that is open'); return { problems, files: [] }; }
      if (t === ')' && from.run) joins = JOINED;
      if (t === '}' && from.fn === 'plugin {' && /[/\\(]|\.\./.test(css.slice(from.at, at).replace(/\/\*[^]*?\*\//g, ''))) bad('@plugin', 'gives a plugin a path or a function, and it may open a file by one: name plain options only', from.at);
      gives = /--(value|modifier)$/.test(from.fn);
    } else if (t === ';' && /[([]/.test(open.at(-1)?.mark)) { bad(t, 'is inside a ( or a [ that is not closed'); return { problems, files: [] }; }

    if (/^[;{}]$/.test(t)) { endRule(); starts = true; } else starts = false;
    run = /^[,/:(){};]$/.test(t) || g.string || g.url || g.set ? '' : run + t;
    touches = (t === ')' && /(theme|color-mix|--[\w-]+)$/.test(closed)) || (touches && run !== '');
    word = g.word ? t : '';
    at += t.length;
  }
  if (problems.length >= MOST) return { problems: problems.slice(0, MOST), files: [] };
  endWhole();
  endRule();
  if (open.length) bad(open.at(-1).mark, 'is never closed', open.at(-1).at);
  return { problems, files: [...files.values()], css: bare.map((from, i) => css.slice(from, bare[i + 1])).join('./') };
}

// Where a class may hold any CSS, as Tailwind reads one: bg-[...], text-sm/[...], @[...], bg-(--x,...),
// and a bracket with none of these before it, a class as [color:...] and a variant as [&_p]:flex
const CLASS = /(?<=[\w%.-])-(?:\[|\((?=(?:[\w-]*:)?--))|(?<=[\w\])%.])\/(?:\[|\((?=--))|@?\[/g;
const PROPERTY = /^\[(?:[a-z-]+|--[^ \t\r\n\f:]+):/;
// In an @apply Tailwind takes any name, though its scanner finds no such class in a text
const APPLIED = /^\[[a-z-][^:]*:/;
// The address of a link in markdown, which Tailwind makes no class of
const LINK = /^\[https?:\/\/[\w.~:/?#@=&+^%-]*$/;
// The functions a class may call: none names a file, by any build
const FUNCTIONS = new Set(`calc min max clamp round mod rem sin cos tan asin acos atan atan2 pow sqrt hypot log exp abs sign
  var env attr theme --theme --spacing --alpha rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix light-dark
  linear-gradient radial-gradient conic-gradient repeating-linear-gradient repeating-radial-gradient repeating-conic-gradient
  cubic-bezier steps linear minmax repeat fit-content counter counters blur brightness contrast drop-shadow grayscale
  hue-rotate invert opacity saturate sepia translate translatex translatey translatez translate3d scale scalex scaley
  scalez scale3d rotate rotatex rotatey rotatez rotate3d skew skewx skewy matrix matrix3d perspective circle ellipse inset
  polygon path rect xywh anchor anchor-size scroll view format
  ray shape superellipse contrast-color calc-size sibling-index sibling-count progress is not where has nth-child nth-last-child nth-of-type
  nth-last-of-type lang dir host host-context part slotted state @media @supports @container style selector`.split(/\s+/));

/** The value without each plain url() of the mockup's own picture, or of none. */
const withoutOwn = (value) => value.replace(new RegExp(URL, 'g'), (url, at) => {
  const { why, file } = imageAt(urlOf(url));
  // without ./ a build may look for the file among packages, and nothing says it is in assets/
  return /[^_,:/(]/.test(value[at - 1] ?? '') || /\(/.test(urlOf(url)) || why || (file && !urlOf(url).startsWith('./')) ? url : ' ';
});

/**
 * Whether the CSS a class holds may name a file but by a plain url(), or make a name of parts: it
 * calls only what is on the list, by its whole name, in a string too, for a build looks there. A
 * comment that one class opens may end in another, and Tailwind writes a value where theme() stood.
 * No build opens a path in a selector, so there only the names that do name a file are refused.
 */
function namesFile(value, selector) {
  const css = withoutOwn(value);
  const spaced = css.replace(/\\_|_/g, (space) => (space === '_' ? ' ' : '_'));
  const read = plain(spaced);
  if ((selector ? /\$[&'`]/ : BESIDE_IT).test(value) && !new RegExp(`^(content:)?${STRING}$`).test(value)) return true;
  if (LIKE_CSS.test(read) || /composes|:import/.test(read)) return true;
  if (!selector && (LEAVES_IN_CLASS.test(read) || MODULE.test(plain(css)) || read.split(/[\s()]+/).some(rooted) || /[\s,(:](url|image-set)([\s,)]|$)/i.test(` ${read}`))) return true;
  // Tailwind up to 4.2 moves a shadow's colour to where its text first stands: 0urlx_0_x is 0urlvar(--tw-shadow-color, x)_0_x
  const words = (text) => text.replace(/^(--[\w-]+|[a-z-]+):/, '').replace(new RegExp(String.raw`(\\(?:[\da-f]{1,6}[ \t\r\n\f]?|[^]))|${STRING}`, 'gi'), (all, escape) => (escape ? plain(escape).replace(/\W/, '-') : "''"));
  // a _ in the name var() is given stays one
  if (!selector && (/(url|image-set)[^ \t\r\n\f,)]/i.test(words(spaced)) || words(css).split(/[^\w-]/).some((name) => name.includes('--') && /(url|image-set)_/i.test(name)))) return true;
  const theme = /(theme|color-mix|--[\w-]{1,40})\(/.test(css);
  const swapped = theme || /var\(/.test(css);
  const quoted = /["']/.test(css); // so a bracket may be text, and which name one closes is not known
  const mixes = /color-mix\(/i.test(css);
  const called = []; // the name before each bracket still open
  let closed = ''; // the last one closed
  for (const { 0: mark, index } of css.matchAll(/[()]/g)) {
    if (mark === ')') { closed = called.pop(); continue; }
    let from = index; // back to where a build has the name start: any other mark, or an escape, is part of it
    while (from > 0 && !/[ \t\r\n\f,:/()"']/.test(css[from - 1])) from -= 1;
    const name = css.slice(from, index);
    called.push(name);
    if (name.length > LONGEST_CALL || /url|src/i.test(name)) return true;
    if (selector) continue;
    if (name.includes('\\') || css[from - 2] === '\\') return true;
    // calc(var(--a)+(1px)), but not after what Tailwind writes a value for
    const kept = quoted ? !theme : !/(theme|--alpha|color-mix)$/i.test(closed) && !(mixes && /var$/i.test(closed));
    if (css[from - 1] === ')' && !(kept ? /^[-+*_]/ : /_/).test(name)) return true;
    const plainName = name.match(/[^_+*[=<>~!|]*$/)[0].replace(/^(?:[\d.]+[a-z%]*-|-(?!-))/i, ''); // 100%-calc(
    if (plainName && !FUNCTIONS.has(plainName.toLowerCase())) return true;
  }
  return (swapped && /[(,][\s_]*[*/]|[*/.][\s_]*[,)]/.test(css)) || (theme && /,[\s_]*\)/.test(css));
}

/**
 * Whether a word has in it what a build follows in a class, or a part of such a name. A build joins the
 * parts of one that have between them what Tailwind writes in, or a comment, which another class may
 * close: so a word counts when a comment opens in it after a first part. A ) that closes nothing is
 * dropped, so it may stand between too, and a colour is written as peru, whose u takes the rl after it.
 */
const followed = (word) => /composes|import/i.test(word) || /url|image-set|src|theme|(?:\)|\*\/)rl/i.test(word.slice(0, word.lastIndexOf('(') + 1))
  || /url|(?:[uris]|rl|im|ima|imag|image|image-|image-set?|src)\)*\/\*/i.test(word.slice(0, word.lastIndexOf('/*') + 2));

/**
 * Why a class in this text cannot go to an app, one line each: Tailwind makes CSS of a class in any
 * file it scans, so a bg-[...] with a url() in it, in a page or a string, has the build open that file.
 * The line does not quote the class, for a log or a report that holds it may be scanned too. bytes: the
 * text is a picture or the like, which looks like a class now and then, so there one counts only if followed().
 */
export function classProblems(name, text, { named = PROPERTY, bytes = false } = {}) {
  const problems = [];
  let [run, may] = [0, false]; // where the text without a space ends, and whether it can name a file
  let left = 1e7; // characters: brackets in brackets are each read to their own end
  for (const { 0: start, index } of text.matchAll(CLASS)) {
    if (index >= run) {
      const [all] = text.slice(index).match(/^[^ \t\r\n\f]*/);
      // with a shadow's name before it, for Tailwind puts what is around a $' of a shadow's colour in its place
      may = /[(\\@$/%~!]|file:|composes/i.test(all) && (!bytes || /shadow/.test(text.slice(run, index + all.length)) || followed(plain(all.replace(/_+/g, ' '))));
      run = index + all.length;
    }
    if (!may) continue;
    let end = index + start.length - 1; // to the bracket that closes the class
    const closes = []; // the bracket that closes each one open; another is passed over, as is all in quotes
    let odd = false; // one closes nothing, and some builds drop what is before it
    for (let quote = ''; end < run; end += 1) {
      const c = text[end];
      if (c === '\\') end += 1;
      else if (quote) quote = c === quote ? '' : quote;
      else if (/["'`]/.test(c)) quote = c;
      else if (c === '[' || c === '(') closes.push(c === '[' ? ']' : ')');
      // Tailwind reads on past a ] with nothing before it: bg-linear-[]x)...]
      else if (c === closes.at(-1) && end > index + start.length) { closes.pop(); if (!closes.length) break; }
      else if (c === ']' || c === ')') odd = true;
    }
    if ((left -= end - index) <= 0) return [`${name}: has too many brackets inside brackets to be read for classes`];
    const variant = end + 2 < run && text[end + 1] === ':';
    // @[...] is a class before a : or a / alone, and else the scanner takes one from its [
    const own = start === '@[' && !variant && text[end + 1] !== '/' ? '[' : start;
    const value = text.slice(index + start.length - own.length, end);
    if (!variant && LINK.test(value)) continue;
    const property = own !== '[' || named.test(value);
    // a variant written as a property makes a selector that a build reads as one, with the class's own name in it
    const both = own === '[' && property && variant && value.includes('(');
    if ((!property && !variant) || !both && !(odd && property) && !namesFile(value.slice(own.length), !property && !/^\[_*@/.test(value))) continue;
    const before = text.slice(Math.max(0, index - 40), index + 1).match(/[\w:-]*$/)[0];
    problems.push(`${name}:${text.slice(0, index).split('\n').length}: the class ${before}${start.at(-1)}... names a file, or calls what is not on the list of functions that name none (lib/sheets.mjs): put it in a sheet in assets/, a picture by a plain url(./...)`);
    if (problems.length === MOST) return problems;
  }
  return problems;
}

/**
 * Why a text cannot be written into an app's source: Tailwind 3 takes more there for a class than
 * Tailwind 4, so no word may have a url() or an image-set() after a [, but of the mockup's own picture.
 * A minifier writes rgb(205 133 63) as peru, and rl( after it is a url( then.
 */
export function sourceProblems(name, text) {
  const problems = classProblems(name, text);
  if (problems.length) return problems;
  for (const { 0: word, index } of text.matchAll(/[^ \t\r\n\f]+/g)) {
    if (!word.includes('[')) continue;
    const read = plain(withoutOwn(word).replace(/_/g, ' '));
    if (/url|image-set|^[^)]*\)[^]*rl/i.test(read.slice(read.indexOf('['), read.lastIndexOf('(') + 1))) problems.push(`${name}:${text.slice(0, index).split('\n').length}: has a url() or an image-set() after a [ in one word, which Tailwind 3 may take for a class: put a space between them`);
  }
  return problems.slice(0, MOST);
}

// What Tailwind does not scan: a .css file, and what is in the folders of a folder by these names (an
// app that names mockup/*/*.html reads a file in one). It passes over a picture, but not where an app's
// pattern names it. The engine that runs may be in the mockup; an ignore file there does not stop every build.
const SHEETS = /[^/]\.css$/;
const FOLDERS = ['.git', 'node_modules'];
const ENGINE = realpathSync.native(join(fileURLToPath(import.meta.url), '../../..'));

/** Whether a path a sheet names is a file in the mockup's assets/. */
const isFile = (mockup, path) => statSync(join(mockup, 'assets', path), { throwIfNoEntry: false })?.isFile() ?? false;

/** The name of each folder the mockup is in, its own too, in lower case. */
export const foldersOf = (mockup) => [resolve(mockup), realpathSync.native(mockup)].flatMap((path) => path.toLowerCase().split(/[/\\]/));

/**
 * Why the mockup cannot be handed to an app: its sheets, and the classes in its text, which a build
 * scans if the mockup is kept in the app's folder. Read before the client signs, and by the import.
 */
export function handOverProblems(mockup) {
  const problems = [];
  const folders = foldersOf(mockup);
  for (const f of CSS_FILES) {
    if (!existsSync(join(mockup, 'assets', f))) continue;
    const sheet = sheetPaths(f, readFileSync(join(mockup, 'assets', f), 'utf8'), folders);
    problems.push(...sheet.problems);
    for (const { ref, path } of sheet.files) if (!isFile(mockup, path)) problems.push(`${f}: url(${ref}) is not there`);
  }
  const seen = new Set(); // by real path, for a build follows a link, and one may lead back
  const read = (path, name, shut) => {
    const real = realpathSync.native(join(mockup, path));
    const folder = statSync(real).isDirectory();
    if (folder ? shut || real === ENGINE : SHEETS.test(path)) return;
    if (folder && FOLDERS.includes(name)) return void walk(`${path}/`, true);
    if (seen.has(real)) return;
    seen.add(real);
    if (folder) walk(`${path}/`);
    else {
      const file = readFileSync(real);
      const bytes = !isUtf8(file);
      problems.push(...classProblems(path, file.toString(bytes ? 'latin1' : 'utf8'), { bytes }));
    }
  };
  const walk = (dir, shut = false) => {
    for (const name of readdirSync(join(mockup, dir)).sort()) {
      // the checks write in .mockup-engine/ while this reads
      try { read(`${dir}${name}`, name, shut); } catch (e) { if (e.code !== 'ENOENT' || !dir.startsWith('.mockup-engine/')) throw e; }
    }
  };
  walk('');
  return problems;
}
