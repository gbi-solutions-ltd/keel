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
  top-left-corner top-left top-center top-right top-right-corner bottom-left-corner bottom-left bottom-center
  bottom-right bottom-right-corner left-top left-middle left-bottom right-top right-middle right-bottom
  namespace charset color-profile -ms-viewport theme utility variant custom-variant slot apply`.split(/\s+/));

const FONT_OR_IMAGE = /\.(woff2?|ttf|otf|eot|svg|png|jpe?g|gif|webp|avif|ico|cur)$/i;
// A package and no path in it, for the app may be a package that holds the mockup; a sheet may be
// one file at a package's top
const PACKAGE = /^(?!.*\.\.)(@[a-z0-9-][\w.-]*\/)?[a-z0-9][\w.-]*$/i;
const SHEET = /^(?!.*\.\.)(\.\/([\w-][\w.-]*\/)*[\w-][\w.-]*|(@[a-z0-9-][\w.-]*\/)?[a-z0-9][\w.-]*(\/[\w-][\w.-]*\.css)?|tailwindcss\/(theme|preflight|utilities))$/i;
const NAME = String.raw`[\p{L}\p{N}_](?:[\p{L}\p{M}\p{N}_@.+,= -]|%20)*`;
// No / after a comma or a space, where a build may cut a list: what is left would be a path from the root
// A query is a version alone: a build may ask it what the file is, as x.cur?x.less or x.svg?vue&lang=js
const PATH = new RegExp(String.raw`^(?!.*(?:\.\.|[ ,]/))(?:\./)?(${NAME}(?:/${NAME})*)(?:\?(?:(?:v|t)=(?:[\w-]|\.\d)*|(?=[a-zA-Z_-]*\d)[\w-]*)?)?(?:#[\w-]*(?:&v=(?:[\w-]|\.\d)*)?)?$`, 'u');
// A brace holds plain names alone: Tailwind writes them out before it looks for the folder, and .{.,x}
// is a .. then
const SCANNED = /^\.\.\/(components|pages)(\/([\w@*-]|\{[\w-]+(,[\w-]+)*\})([\w@.*-]|\{[\w-]+(,[\w-]+)*\})*)*\/?$/;
// Tailwind passes over a picture in a folder it scans, but not one called .PNG, nor where a pattern's
// last part may name it. handOverProblems reads each for classes, whatever this lets through
const KIND = String.raw`(?!(?:woff2?|ttf|otf|eot|png|jpe?g|gif|webp|avif|ico|cur)\b)\w+`;
const NO_PICTURE = new RegExp(String.raw`/(?:[^/.*]+|\*\*(?:/\*)?|[^/]*\.(?:${KIND}|\{${KIND}(?:,${KIND})*\}))/?$`, 'i');
const scanProblem = (path) => (!SCANNED.test(path) ? 'scans something other than ../components and ../pages' : NO_PICTURE.test(path) ? null : 'may scan a picture: name a folder, or end in **/* or the files\' extension, as *.vue');
// In lower case and with no part that is .. (14..32 is honest), for a build that does not take it as an
// address takes it as a path, and so an @import needs its https: Tailwind opens //etc/x.css as a file.
// cssnano undoes the escapes of one and the wide letters of its host, a wide bracket too, and writes it with
// no quotes: so a host is plain, and an escape gives a space, a letter not in ASCII or one of # & + , / : ; = ? @ [ ] { | }
const REMOTE = /^(https?:)?\/\/(?!.*(\/\*|,\/|\.\.(?!\w)))\w[\w.-]*(?::\d+)?(?:[/?#](?:[^\s!~\\"'()%\x00-\x1f\x7f]|%(?:2[03bBcCfF6]|3[abdfABDF]|40|5[bdBD]|7[b-dB-D]|[89a-fA-F][\da-fA-F]))*)?$/;
const REMOTE_SHEET = new RegExp(REMOTE.source.replace(')?', ')'));
// A picture or a font in base64, or an SVG as text. webpack reads other types, a manifest with the files it
// names among them, and Rspack asks a rule's test, as /\.less$/, of the whole address: so none ends in a name
const DATA = /^data:(?:(?:image|font)\/[\w.+-]+|application\/(?:(?:x-)?(?:font|woff)[\w-]*|vnd\.ms-(?:fontobject|opentype)|octet-stream))(?:;[\w=-]+)*;base64,(?:[\w+/=\s]|%(?:2[bBfF]|3[dD]))*$/;
const SVG = /^data:image\/svg\+xml(?:;(?![bB][aA][sS][eE]64)[\w=-]+)*,(?=(?:\s|%20|%0[aAdD])*(?:<|%3[cC]))(?![^]*\.\w+[?#])(?![^]*%(?:21|7[eE]|5[cC]))[^!~\\]*(?:>|%3[eE])(?:\s|%20|%0[aAdD])*(?:#[\w-]*)?$/;
// What a build follows in one: a url() of anything but an id, and quotes do not hide it; nor what an optimiser
// undoes and writes in quotes of its own, as &#39; and all but the three that it writes back
const DATA_NAMES = /\/\*|\.\.\/|\(\s*["']?\/|image-set\(|url\((?!["']?#)|sourceMappingURL|(?<!^)data:image\/svg|&(?!(?:amp|lt|gt);)/i;
// What a build may take for CSS where it stands in a string
const LIKE_CSS = /\/\*|\*\/|url\(|image-set\(|sourceMappingURL|@(import|plugin|config|reference|source)\b|@[^\s"'#()/;[\]{}\\@]*value/i;
// The rest of what a build follows in CSS modules: composes, compose-with, :import, and the from "file" of a
// value or of webpack's var(--x from "file"). Compact JSON may hold "valid_from","b", which names none.
const MODULE_FILE = /compose(s|-with)|:import|(\s|\*\/)from\s*(\/\*|["'](?=[\w.~@/\\-]|[^"'/]*\/))/i;
// The at-rules a class may be under. postcss-modules-values takes any with value in its name for a @value
const VARIANT_RULE = /^\s*@(media|supports|container|layer|starting-style|scope)\b/i;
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

const JOINED = 'is joined by a build to what the function before it gives: put a space between';
const OPENS = 'holds the name of a function that opens a file, and a build may write it before a bracket: give it another name';
const REPLACED = 'holds a $ that a build may take as written as what stands beside it: leave out a $ before $, &, a quote or a backtick';
const PART = 'holds a part of a path that leaves its folder, such as ../ or /x/y, %2f, file: or a ~ or a ! with no space after it';
const BESIDE_SET = 'stands beside a string or a value that a build writes in, or in a custom property, and a build writes a url() round each string there: give the image-set() a declaration of its own';
const NOT_LISTED = 'is not on the list of functions that name no file (lib/sheets.mjs), or is a bracket with no function before it, and a build may join it to a name: write a sum in a calc()';
const NO_SELECTOR = 'is not a function of a selector, and nesting may join it to a name that opens a file';
// Tailwind 4 takes the quotes off a string in a theme() and writes what is after its / as CSS
const THEMED = /^[\w\s.,%/[\]-]*(?:var\(--[\w-]+\)\s*)?$/;
// Autoprefixer writes a url() round any string with a number after it, in a declaration that has an image-set()
const SET = /(?<![\w-])(?:-webkit-)?image-set/i;
const STRING_BY_SET = /["']|(?:theme|var|--[\w-]+)\(/i;
// A var() of more than a name: webpack opens the file of a var(--x from "file") in a CSS module
const GAP = String.raw`(?:\s|/\*(?:[^*]|\*(?!/))*\*/)*`;
const VAR = new RegExp(String.raw`(?<![\w-])var\((?!${GAP}${WORD}${GAP}[,)])`, 'i');
const NOT_A_NAME = 'has more than a name before its comma or its end, and a build may open a file by it';
/** The at-rules whose string is a path, and is read as one. */
const NAMING = /^(import|reference|plugin|config|source)$/;

/** The functions where Tailwind may write a value, so that it stands beside what is next to them. */
const SWAPPED = /(theme|color-mix|var|--[\w-]+)$/i;

const inside = (string) => string.slice(1, -1);
// What an SVG is made of, each written in one way alone, for two parsers do not end the others at one place:
// xml5ever, which Parcel reads with, ends a comment at --!> too
const COMMENT = /<!--(?!-?>)((?!--)[^])*-->/y;
const CDATA = /<!\[CDATA\[([^<>]*)\]\]>/y;
const HEAD = /<\?(?!xml-)[\w:-]+(?:[ \t\r\n][^<>?]*)?\?>|<!doctype[ \t\r\n][^<>[]*>/iy;
const TAG = /<(\/?)(?:[\w.-]+:)?([\w.-]+)/y;
const ATTRIBUTE = /[ \t\r\n]+(?:[\w.-]+:)?([\w.-]+)[ \t\r\n]*=[ \t\r\n]*(?:"([^"<]*)"|'([^'<]*)')/y;
const TAG_END = /[ \t\r\n]*(\/?)>/y;
// What Parcel reads in one as a page, and what of an attribute it opens
const PAGE = /^(script|foreignObject|iframe|object|embed|link|meta|img|picture|source|video|audio|track|base|input)$/i;
const LINKS = /^(href|src|srcset|imagesrcset|data|poster|action|formaction|background)$/i;
const LINK_IN_SVG = /^(#[^\s,]*|https?:\/\/[^\s,]*|data:image\/(png|jpe?g|gif|webp);base64,[\w+/=\s]*)?$/;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * The text and the attributes of an SVG in which no build finds a file or a script, or null. It is read tag
 * by tag, and what is not plain is refused: a build undoes entities and joins what a comment or a tag parts.
 */
function readSvg(svg) {
  let plainText = true;
  const decode = (text) => text.replace(/&(?:#x([\da-f]{1,6});|#(\d{1,7});|(amp|lt|gt|quot|apos);|#|[a-z])/gi, (all, hex, dec, name) => {
    if (!hex && !dec && !name) { plainText = false; return all; }
    return name ? ENTITIES[name.toLowerCase()] : String.fromCodePoint(Math.min(hex ? parseInt(hex, 16) : +dec, 0x10ffff));
  });
  const isPlainCss = (css) => { const { problems, files } = sheetPaths('', css, { sheets: [], packages: [] }); return !problems.length && !files.length; };
  // Vite writes a small one into the sheet as text, and then looks there for an image-set()
  const names = (words) => /src\(|image-set\(|url\((?![ \t\r\n\f]*["']?#)/i.test(words);
  if (names(svg)) return null;
  const values = [];
  let [text, style, at] = ['', null, 0]; // all text, and that of a <style> still open
  const next = (pattern) => { pattern.lastIndex = at; const found = pattern.exec(svg); at += found?.[0].length ?? 0; return found; };
  const add = (more) => { text += more; if (style !== null) style += more; };
  while (at < svg.length) {
    const words = next(/[^<]+/y);
    if (words) { add(decode(words[0])); continue; }
    const data = next(CDATA);
    if (data) { add(data[1]); continue; }
    if (style === null && (next(COMMENT) || next(HEAD))) continue;
    const [, closes, name] = next(TAG) ?? [];
    if (!name || PAGE.test(name)) return null;
    const isStyle = /^style$/i.test(name);
    if (style !== null) { if (!isStyle || !closes || !isPlainCss(style)) return null; style = null; }
    for (let found; (found = next(ATTRIBUTE));) {
      const [, key, double, single] = found;
      const value = decode(double ?? single);
      values.push(value);
      // these run where someone opens the picture itself
      if (/^on/i.test(key) || (/^attributeName$/i.test(key) && /^\s*([\w.-]+:)?(href|on\w*)\s*$/i.test(value))) return null;
      if (LINKS.test(key) ? !LINK_IN_SVG.test(value.trim()) : /1999\/xhtml/i.test(value)) return null;
      if (isStyle && (/^lang$/i.test(key) || (/^type$/i.test(key) && !/^(text\/css)?$/.test(value)))) return null;
      if (/^style$/i.test(key) ? !isPlainCss(`a{${value}}`) : names(value) || (value.includes('\\') && value.includes('('))) return null;
    }
    const end = next(TAG_END);
    if (!end) return null;
    if (isStyle && !closes && !end[1]) style = '';
  }
  return plainText && style === null && !names(text) ? { text, values } : null;
}
/** Whether an SVG as data: is safe where an optimiser rewrites it, joins its parts and puts it in quotes. */
const isPlainSvg = (svg) => { const read = readSvg(svg); return !!read && !/[(/@"']/.test(read.text) && !read.values.some((value) => /["']/.test(value)) && !/<[!?](?!xml\s)/.test(svg); };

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
  if (DATA.test(data)) return {};
  if (SVG.test(data)) {
    const svg = data.replace(/%([0-7][\da-f])/gi, (all, hex) => String.fromCharCode(parseInt(hex, 16)));
    // it takes a tab or an empty line out, and joins what they part
    if (!DATA_NAMES.test(svg) && !DATA_NAMES.test(svg.replace(/[\x00-\x1f\x7f]/g, '')) && isPlainSvg(svg.slice(svg.indexOf(',') + 1))) return {};
  }
  const file = path.match(PATH)?.[1].replaceAll('%20', ' ');
  if (!file) return { why: 'is not a plain path to a file in assets/ (letters, digits and _ @ - . + , = or a space, with no .., and after a ? a version with a digit in it, as ?v=4.7.0), a picture or a font in base64, or an SVG as text, with no quote but round an attribute' };
  if (/(^|\/)node_modules\//i.test(file)) return { why: 'is in a folder that no check reads: put it in another' };
  return FONT_OR_IMAGE.test(file) ? { file } : { why: 'is not a font or an image: only those are copied beside a sheet' };
}

/** The sheet of the mockup that an @import or an @reference names, or undefined. */
const besideIt = (path) => CSS_FILES.find((f) => path === f || path === `./${f}`);

/** Why an at-rule's text, from its name to its end, cannot go to an app, or null; app as in sheetPaths. */
function ruleProblem(name, text, { folders = [], sheets = CSS_FILES, packages }) {
  const only = text.match(new RegExp(`^\\s+(${STRING})\\s*$`))?.[1];
  const near = (path) => (folders.includes(path.split('/')[0].toLowerCase()) ? 'names a folder the mockup is in, and an app may look there before it looks for a package'
    : packages && !/^tailwindcss(\/|$)/.test(path) && !packages.includes(path.match(/^(?:@[^/]*\/)?[^/]*/)[0]) ? "is of a package that the app's package.json does not have in dependencies or devDependencies, and a build may open a file of the app's by that name: add the package there first" : null);
  const sheet = (path) => {
    if (REMOTE_SHEET.test(path) || sheets.includes(besideIt(path))) return null;
    if (!SHEET.test(path) || FONT_OR_IMAGE.test(path)) return 'does not name a stylesheet beside it or a package';
    // a build looks for one that is not there in the folder it runs in, or in an app's baseUrl
    return path.startsWith('./') || besideIt(path) ? `names a sheet that is not copied beside it: only ${CSS_FILES.join(', ')} are, where the mockup has them` : near(path);
  };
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
 * among packages, as does each sheet an @import or an @reference names. It stops at the first thing
 * it cannot read, for nothing after that is sure, and at MOST problems. app: what may be named,
 * { folders: foldersOf the mockup the sheet is in, sheets: those of CSS_FILES that are beside it,
 * packages: those the app declares, or undefined where it is not known }.
 */
export function sheetPaths(name, css, app = {}) {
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
  let rule = null; // the at-rule whose text is being read: { name, text, at, mark: whether an @ is in the text, asks: whether one is in this part of its list }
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
  let calls = ''; // a function that is none of a selector's, where a { would show that it stood in one
  let unlisted = ''; // a bracket of no function on the list, where a { would show that it stood in a selector
  let last = false; // after an !important, where Tailwind cuts a value: what was to be closed after it stays open
  let closed = ''; // the function the last bracket closed
  let slashed = false; // right after a var() with a / before it
  let said = ''; // the statement without its comments and each plain url() and image-set()
  let gives = false; // right after a --value() or a --modifier(), where Tailwind writes what a class holds
  // No build opens a path in a selector. Most at-rules hold none, and a style() or a (a: b) in one is a value
  const hold = (text) => {
    if (!rule || rule.name === 'scope' || (rule.name === 'custom-variant' && !rule.mark) || open.at(-1)?.selects) held = short(text);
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
    const why = ruleProblem(rule.name, rule.text, app) ?? (classProblems('', rule.text, { named: APPLIED }).length ? 'holds a class that names a file, or calls what is not on the list of functions that name none (lib/sheets.mjs): write it as CSS' : null);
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
      if (/webpack[A-Z]/.test(t)) bad(short(t), 'is a comment that webpack may run as a script: take it out');
      if (/[#@]\s*sourceMappingURL(?!=[\w.-]+\.map\s*\*\/$)/.test(t)) bad(short(t), 'names a source map that is not beside the sheet');
      if (run) joins = 'is joined to what is before the comment by some builds';
      at += t.length;
      continue;
    }
    if (g.space) { endWhole(); run = ''; path = ''; joins = ''; beside = ''; touches = false; gives = false; slashed = false; if (rule) rule.text += t; said += ' '; at += t.length; continue; }
    if (gives && /^[*/]$/.test(t)) bad(`)${short(css.slice(at, at + 40))}`, 'touches what the function before it gives: put a space between');
    const top = open.at(-1);
    // Optimisers write translate(1px)rotate(1deg), and no colour makes a name that opens a file with one on the
    // list. A var() is none of them, for a build may write anything in its place
    const call = g.word && css[at + t.length] === '(' ? t.toLowerCase() : '';
    if (rule?.name === 'apply' && /^_/.test(t)) { joins = ''; touches = false; } // a space there
    const apart = closed?.startsWith('@') ? /^(and|or)$/i.test(t) : joins === JOINED && !SWAPPED.test(closed) && !SWAPPED.test(call) && ((call !== 'var' && FUNCTIONS.has(call)) || call === 'tech');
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
    if (t === '*' && slashed) bad(short(css.slice(at, at + 40)), 'makes a comment mark where the var() before it gives nothing: put a space between');
    slashed = false;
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
    if (/^[;{}]$/.test(t)) {
      if ((t !== '{' || rule) && SET.test(said) && (STRING_BY_SET.test(said) || /^(--|initial-value$)/i.test(first))) bad('an image-set()', BESIDE_SET);
      said = '';
    } else said += g.set ? 'image-set()' : g.url && !/["']\s*data:image\/svg/i.test(t) ? 'url()' : t;
    if (t === '{' && calls && !rule) bad(calls, NO_SELECTOR);
    if (/^var$/i.test(t) && css.slice(at, at + 2 * LONGEST).search(VAR) === 0) bad(short(css.slice(at, at + 40)), NOT_A_NAME);
    if (/^[;}]$/.test(t) && unlisted) bad(unlisted, NOT_LISTED);
    if (/^[;{}]$/.test(t)) calls = unlisted = '';
    if (css[at + t.length] === ':' && /^file$/i.test(t) && !/^[.#]$/.test(prior) && rule?.name !== 'apply') bad(short(css.slice(at, at + 40)), PART);
    if (g.at && !(rule?.name === 'apply' || (rule?.name === 'custom-variant' && /^@(media|supports|container)$/.test(t)))) {
      if (!starts) bad(t, 'is not at the start of a rule');
      endRule();
      rule = { name: t.slice(1), text: '', at, mark: false, asks: false };
    } else if (rule && !/^[;{}]$/.test(t)) { rule.text += t; rule.mark ||= t.includes('@'); rule.asks = !(t === ',' && open.length === 1) && (rule.asks || t.startsWith('@')); }
    if ((g.string || g.url) && /^(import|reference)$/.test(rule?.name)) {
      const ref = g.url ? urlOf(t) : inside(t);
      if (CSS_FILES.includes(ref)) bare.push(css.indexOf(ref, at));
    }
    if (g.url && rule?.name !== 'import') image(short(t), urlOf(t), at);
    if (g.set) {
      const what = short(t);
      if (/data:/.test(t)) bad(what, 'has data in it, which a build may cut into names');
      if (/\.svg\b/i.test(t)) bad(what, 'is an SVG, whose text Vite writes there and may cut into names: use a url() alone, or a picture');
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
    if (g.string && open.some(({ fn }) => /theme$/i.test(fn)) && !THEMED.test(inside(t))) bad(short(t), 'is in a theme() and is not a plain path, as colors.red.500 / 50%, and Tailwind writes it as CSS');
    if (g.string && /^from$/i.test(word)) bad(`from ${short(t)}`, 'names a sheet, and a build of CSS modules follows it');
    if (g.word && /^_*compose(s|-with)$/i.test(t)) bad(t, 'does nothing in a mockup, and a build of CSS modules follows it');
    if (g.word && (top?.swaps || /^(--|initial-value$)/i.test(first)) && rule?.name !== 'keyframes' && /^(?!--).*(url|image-set)/i.test(t)) bad(t, OPENS);
    if (g.word === '--' && css[at + 2] === '>') bad('-->', 'is not CSS that every build reads alike');

    if (starts) first = t;
    if (t === '(' || t === '[' || t === '{') {
      if (t === '{' && /[([]/.test(open.at(-1)?.mark)) { bad(t, 'is inside a ( or a [ that is not closed'); return { problems, files: [] }; }
      if (t === '{' && top?.fn === 'plugin {') { bad('@plugin', 'has a block in it, and Tailwind takes plain options only', top.at); return { problems, files: [] }; }
      if (t === '{' && first.startsWith('--')) bad(first, 'is a block in a custom property, where builds do not agree on what is a comment');
      const fn = t === '(' ? run || word : t === '{' && rule ? `${rule.name} {` : '';
      const scans = fn === 'source' && ['import', 'tailwind'].includes(rule?.name);
      if ((run ? /url|image-set|^import$|^src$|^source$/i : /^(url|import|src|source|(-[a-z]+-)?image-set)$/i).test(fn) && !scans) bad(`${short(fn)}(`, 'is not a url() or an image-set() in the plain form: url("img/x.png"), image-set(url("img/x.png") 1x)');
      if (t === '(' && !SELECTORS.has(run.toLowerCase())) {
        if (!rule) calls ||= `${short(run)}(`;
        else if (rule.name === 'custom-variant' && (run ? !FUNCTIONS.has(run.toLowerCase()) : open.length && !rule.asks)) bad(`${short(run)}(`, NO_SELECTOR);
      }
      if (t === '(' && !rule) {
        const called = calledBy(run).toLowerCase();
        const listed = called ? FUNCTIONS.has(called.replace(/^(webkit|moz|ms|o)-/, '')) || IN_SHEETS.test(called) : SUM.test(css.slice(at, at + LONGEST)) || (top?.mark === '(' && /^([-+*/(,]|and|or|not)$/i.test(prior));
        if (!listed) unlisted ||= `${short(run)}(`;
      }
      open.push({ mark: t, fn, at, run, swaps: top?.swaps || SWAPPED.test(fn) || fn === 'theme {', selects: top?.selects || fn === 'selector' });
    } else if (t === ')' || t === ']' || t === '}') {
      const from = open.pop();
      closed = from?.fn;
      if (`${from?.mark}${t}` !== { ')': '()', ']': '[]', '}': '{}' }[t]) { bad(t, 'closes nothing that is open'); return { problems, files: [] }; }
      if (t === ')' && from.run) joins = JOINED;
      if (t === '}' && from.fn === 'plugin {' && /[/\\(]|\.\./.test(css.slice(from.at, at).replace(/\/\*[^]*?\*\//g, ''))) bad('@plugin', 'gives a plugin a path or a function, and it may open a file by one: name plain options only', from.at);
      gives = /--(value|modifier)$/.test(from.fn);
      slashed = /^var$/i.test(from.run) && css[from.at - 4] === '/';
    } else if (t === ';' && /[([]/.test(open.at(-1)?.mark)) { bad(t, 'is inside a ( or a [ that is not closed'); return { problems, files: [] }; }

    if (/^[;{}]$/.test(t)) { endRule(); starts = true; } else starts = false;
    run = /^[,/:(){};]$/.test(t) || g.string || g.url || g.set ? '' : run + t;
    touches = (t === ')' && /(theme|color-mix|--[\w-]+)$/.test(closed)) || (touches && run !== '');
    word = g.word ? t : '';
    at += t.length;
  }
  // Vite and source-map-loader look for one in the whole text, an address and a name included
  if (!problems.length && plain(css.replace(/\/\*[#@]\s*sourceMappingURL=/g, '')).includes('sourceMappingURL')) bad('the sheet', 'holds sourceMappingURL outside its last comment, and a build opens the file that a source map names', css.indexOf('sourceMappingURL'));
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
// Tailwind 3 takes these for one as well
const PROPERTY_3 = /^\[(?:[a-z_-][\w-]*|--[^ \t\r\n\f:]+):/;
// In an @apply Tailwind takes any name, though its scanner finds no such class in a text
const APPLIED = /^\[[a-z_-][^:]*:/;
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

// What a sheet may call besides: these name no file but by a url() in them
const IN_SHEETS = /^(--[\w-]+|((webkit|moz)-)?(gradient|color-stop|from|to|cross-fade|image|element|paint)|local|tech|symbols|if|media|supports|alpha|dximagetransform\.microsoft\.\w+|content|string|leader|target-(counters?|text)|running|random|random-item|first-valid|inherit|toggle|ident|type|device-cmyk|stylistic|styleset|swash|ornaments|annotation|character-variant|constant)$/;
// Numbers alone in a bracket, which name no file whatever a build writes before it
const NUMBERS = String.raw`(?:\d+(?:\.\d+)?|\.\d+)(?:[a-z]+|%)?(?![\w.])|[-+*/\s]`;
const SUM = new RegExp(String.raw`^\((?:${NUMBERS}|\((?:${NUMBERS})*\))*\)`, 'i');
/** The function in what stands before a bracket with nothing between: calc of 100%-calc or of 1px*calc. */
const calledBy = (name) => name.match(/[^_+*[=<>~!|]*$/)[0].replace(/^(?:[\d.]+[a-z%]*-|-(?!-))/i, '');

// The functions of a selector. Nesting, an @apply and an @custom-variant write a selector where a & stands, so
// :im{&port("x")} is :import("x"), which a build of CSS modules opens: no other name has a bracket in one
const SELECTORS = new Set(`is where not has matches any -webkit-any -moz-any nth-child nth-last-child nth-of-type nth-last-of-type
  nth-col nth-last-col scroll-button heading lang dir -moz-locale-dir current host host-context slotted part state cue cue-region highlight picker global local deep
  active-view-transition-type view-transition-group view-transition-image-pair view-transition-old view-transition-new
  v-deep v-slotted v-global`.split(/\s+/));

/** The value without each plain url() of the mockup's own picture, or of none; after: what may be before one, not: what none may hold. */
const withoutOwn = (value, after = /[_,:/(]/, not = /\(/) => value.replace(new RegExp(URL, 'g'), (url, at) => {
  const { why, file } = imageAt(urlOf(url));
  // without ./ a build may look for the file among packages, and nothing says it is in assets/
  return (at && !after.test(value[at - 1])) || not.test(urlOf(url)) || why || (file && !urlOf(url).startsWith('./')) ? url : ' ';
});

/**
 * Whether the CSS a class holds may name a file but by a plain url(), or make a name of parts: it
 * calls only what is on the list, by its whole name, in a string too, for a build looks there. A
 * comment that one class opens may end in another, and Tailwind writes a value where theme() stood.
 * No build opens a path in a selector, so there only the names that do name a file are refused.
 */
function namesFile(value, selector, applied) {
  const css = withoutOwn(value);
  const spaced = css.replace(/\\_|_/g, (space) => (space === '_' ? ' ' : '_'));
  const read = plain(spaced);
  if ((selector ? /\$[&'`]/ : BESIDE_IT).test(value) && !new RegExp(`^(content:)?${STRING}$`).test(value)) return true;
  if ([...css.slice(css.search(/theme\(|$/)).matchAll(new RegExp(STRING, 'g'))].some(([string]) => !THEMED.test(inside(string)))) return true;
  if (LIKE_CSS.test(read) || read.includes('<alpha-value>') || MODULE_FILE.test(read) || (/^\s*@/.test(read) && !VARIANT_RULE.test(read))) return true;
  if (!selector && (LEAVES_IN_CLASS.test(read) || MODULE.test(plain(css)) || read.split(/[\s()]+/).some(rooted) || /[\s,(:](url|image-set)([\s,)]|$)/i.test(` ${read}`) || VAR.test(css))) return true;
  // what a build writes for a var() may be all of a name: its fallback, or a property of :root, where an @apply may stand
  if (!selector && (applied ? /^--|var\(/i : /var\(/i).test(css) && /url|image-set/i.test(plain(css).replace(/^[a-z-]+:|--[\w-]+/g, ''))) return true;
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
    if (applied && selector && !SELECTORS.has(name.toLowerCase())) return true; // elsewhere the class's own name starts the selector
    if (selector) continue;
    if (name.includes('\\') || css[from - 2] === '\\') return true;
    // calc(var(--a)+(1px)), but not after what Tailwind writes a value for
    const kept = quoted ? !theme : !/(theme|--alpha|color-mix)$/i.test(closed) && !(mixes && /var$/i.test(closed));
    if (css[from - 1] === ')' && !(kept ? /^[-+*_]/ : /_/).test(name)) return true;
    const plainName = calledBy(name);
    if (plainName && !FUNCTIONS.has(plainName.toLowerCase())) return true;
  }
  return (swapped && /[(,][\s_]*[*/]|[*/.][\s_]*[,)]/.test(css)) || (theme && /,[\s_]*\)/.test(css));
}

/**
 * Whether a word has in it what a build follows in a class, or a part of such a name. A build joins the
 * parts of one that have between them what Tailwind writes in, or a comment, which another class may
 * close: so a word counts when a comment opens in it after a first part. A ) that closes nothing is
 * dropped, so it may stand between too, and a colour is written as peru, whose u takes the rl after it.
 * Where Tailwind writes an argument for a function, that may be any part, so the function counts. So
 * does a source map, which an older postcss opens, and a path that leaves its folder in any function, for a way to make a name that is not known here.
 */
const followed = (word) => MODULE_FILE.test(word) || /import|var\([^,)]*["'(]|image-set|@[^\s"'#()/;[\]{}\\@]*value|sourceMappingURL|(?<![a-z])webpack[a-z]+:/i.test(word) || /\.\.[/\\]/.test(word.slice(word.search(/[("']/)))
  || /url|image-set|src|theme|color-mix|--alpha|(?:\)|\*\/)rl/i.test(word.slice(0, word.lastIndexOf('(') + 1))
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
  let colon = 0; // where the last bracket before a colon in it closes, for Tailwind 3
  let left = 1e7; // characters: brackets in brackets are each read to their own end
  for (const { 0: start, index } of text.matchAll(CLASS)) {
    if (index >= run) {
      const [all] = text.slice(index).match(/^[^ \t\r\n\f]*/);
      // with a shadow's name before it, for Tailwind puts what is around a $' of a shadow's colour in its place
      may = named === APPLIED || /[(\\@$/%~!]|file:|compose|image-set/i.test(all) && (!bytes || /shadow/.test(text.slice(run, index + all.length)) || followed(plain(all.replace(/_+/g, ' '))));
      run = index + all.length;
      if (named === PROPERTY_3) for (const close of all.matchAll(/\](?:\/[\w-]+)?:(?=[^])/g)) colon = index + close.index;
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
    // Tailwind 3 takes a [ and any ]: after it for a variant, whatever a quote or a bracket between them says
    const variant3 = /^@?\[/.test(start) && colon > index && !named.test(text.slice(index, index + LONGEST_CALL));
    if (variant3) end = colon;
    if ((left -= end - index) <= 0) return [`${name}: has too many brackets inside brackets to be read for classes`];
    const variant = variant3 || (end + 2 < run && text[end + 1] === ':');
    // @[...] is a class before a : or a / alone, and else the scanner takes one from its [
    const own = start === '@[' && !variant && text[end + 1] !== '/' ? '[' : start;
    const value = text.slice(index + start.length - own.length, end);
    if (!variant && LINK.test(value)) continue;
    const property = own !== '[' || named.test(value);
    // a variant written as a property makes a selector that a build reads as one, with the class's own name in it
    const both = own === '[' && property && variant && value.includes('(');
    if ((!property && !variant) || !both && !(odd && property) && !namesFile(value.slice(own.length), !property && !/^\[_*@/.test(value), named === APPLIED)) continue;
    const before = text.slice(Math.max(0, index - 40), index + 1).match(/[\w:-]*$/)[0];
    problems.push(`${name}:${text.slice(0, index).split('\n').length}: the class ${before}${start.at(-1)}... names a file, or calls what is not on the list of functions that name none (lib/sheets.mjs): put it in a sheet in assets/, a picture by a plain url(./...)`);
    if (problems.length === MOST) return problems;
  }
  return problems;
}

// Tailwind 3 writes what is after a [ as it is, and takes a ` for a quote and a ; in a variant, so that
// text can end its rule and start another. It writes what is after the / of a colour for an <alpha-value>. So what a build follows is refused wherever it stands.
const NAMES_FILE = /@(import|plugin|config|reference|source)\b|@[^\s"'#()/;[\]{}\\@]*value|sourceMappingURL|(?<![a-z])webpack[a-z]+:|<alpha-value>|[;{}]\s*@/i;
// And before a bracket: a name, or what may give a part of one. A minifier writes rgb(205 133 63) as peru,
// and rl( after it is a url( then. Tailwind 3 writes the second argument of a theme() it does not know, and
// with a theme() or a screen() in the value it takes constructor() for a function that gives what follows
// it. A build may drop a comment, which another class may start, so the end of a name after one counts.
const GIVES_NAME = /url|image-set|(theme|screen)\(|(?<![\w-])src\(|^[^)]*\)[^]*rl|\*\/\)*(r?[lc]|mage-set|age-set|ge-set|e-set|-?set|et|t)?\(/i;

/**
 * Why a text cannot be written into an app's source: Tailwind 3 takes more there for a class than
 * Tailwind 4, so no word may have after a [ what a build opens a file for, but a url() of the mockup's own
 * picture.
 */
export function sourceProblems(name, text) {
  const problems = classProblems(name, text, { named: PROPERTY_3 });
  if (problems.length) return problems;
  // Vite opens the source map that a line of a module names, and U+2028 in a string ends a line for it.
  // Next.js looks for its own comment in the text, a string included, and writes what is in it as code
  const map = text.replace(/\\u00([2-7][\da-f])/gi, (all, hex) => String.fromCharCode(parseInt(hex, 16))).search(/[#@](?:\s|\\[a-z])*sourceMappingURL|__next_internal/);
  if (map >= 0) return [`${name}:${text.slice(0, map).split('\n').length}: names a source map or holds a label of Next.js, and a build opens the first and runs the second: take it out`];
  for (const { 0: word, index } of text.matchAll(/[^ \t\r\n\f]+/g)) {
    if (!word.includes('[')) continue;
    const read = (value) => plain(value.replace(/_/g, ' ')).replace(/^[^[]*/, '');
    // the marks of the url() that is cut may be a string's or a comment's, so it holds nothing that ends one
    const held = read(withoutOwn(word, /[_,:/([]/, /[*"'`(){}\\]/));
    if (!NAMES_FILE.test(read(word)) && !MODULE_FILE.test(read(word)) && !GIVES_NAME.test(held.slice(0, held.lastIndexOf('(') + 1))) continue;
    problems.push(`${name}:${text.slice(0, index).split('\n').length}: has a url() or an image-set() after a [ in one word, or what else a build opens a file for or makes one from, which Tailwind 3 may take for a class: put a space between them`);
    if (problems.length === MOST) break;
  }
  return problems;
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
 * scans if the mockup is kept in the app's folder. Read before the client signs, and by the import, which
 * knows the packages the app declares.
 */
export function handOverProblems(mockup, packages) {
  const problems = [];
  const sheets = CSS_FILES.filter((f) => existsSync(join(mockup, 'assets', f)));
  const app = { folders: foldersOf(mockup), sheets, packages };
  for (const f of sheets) {
    const sheet = sheetPaths(f, readFileSync(join(mockup, 'assets', f), 'utf8'), app);
    problems.push(...sheet.problems);
    for (const { ref, path } of sheet.files) {
      if (!isFile(mockup, path)) problems.push(`${f}: url(${ref}) is not there`);
      else if (/\.svg$/i.test(path) && !readSvg(readFileSync(join(mockup, 'assets', path), 'utf8').replace(/^\ufeff/, ''))) problems.push(`assets/${path}: is not an SVG that every build only copies: it has a script, a page's element, a <style> that is not plain CSS, an entity of its own, or a link to something but an #id, a picture in base64 or a web address: take that out`);
    }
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
