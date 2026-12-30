/**
 * sheets.test.mjs: what a mockup may hand to an app's stylesheet build (lib/sheets.mjs, ADR-0025).
 * Each refused sheet here had a real build open a file outside the app or run a script, or is one
 * character from one that did. Run: node --test test/sheets.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classProblems, handOverProblems, sheetPaths, sourceProblems } from '../lib/sheets.mjs';

const problems = (css) => sheetPaths('a.css', css).problems;
/** Each [css, what the refusal says]: refused, once at least, by that. */
const refuses = (cases) => { for (const [css, says] of cases) assert.ok(problems(css).some((p) => (says.test ? says.test(p) : p.includes(says))), `${css}\n${problems(css).join('\n') || 'passed'}`); };
const LEAVES = 'is not a plain path to a file in assets/';
const UNREAD = 'is not CSS that every build reads alike';
/** Runs it in under 1.5 seconds of this process's own time, which a busy machine does not add to. */
const moment = (what, read) => { const from = process.cpuUsage(); read(); const { user } = process.cpuUsage(from); assert.ok(user < 1.5e6, `${what}: ${user / 1000}ms`); };

test('an honest sheet has no problem, and the files it names are listed', () => {
  const css = `@charset "utf-8";
@import "tailwindcss" source(none);
@import "tailwindcss/theme.css" layer(theme); @import "tailwindcss/preflight"; @import "@fontsource/inter/400.css"; @import "tailwindcss" source("../components") prefix(tw);
@import "./tokens.css"; @import url("base.css") screen and (width >= 40em); @import url(https://fonts.example/a.css?family=A:wght@400&display=swap);
@import url("https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap");
@import "tailwindcss" layer(x) theme(static) source(none) important; @import "tailwindcss" theme(inline static) source(none); @import "tailwindcss" important source(none) theme(static); @tailwind utilities source(none);
@reference "./tailwind.css";
@plugin "@tailwindcss/typography"; @plugin "daisyui" { /* a/b */ themes: light --default, dark --prefersdark; root: ":root"; }
@source "../components"; @source '../pages/**/*.{html,js}'; @source "../components/{ui,my-forms}/a.b/*.tsx"; @source "../pages/"; @source "../components/**"; @source "../components/**/*"; @source "../components/{ui,forms}/"; @source "../components/a.b"; @source not "../old"; @source inline("{hover:,}bg-red-500/50 w-[3px]");
@custom-variant internal (&[href^="/"]); @custom-variant any-hover (@media (hover: hover)); @custom-variant x (@supports (d: e)); @custom-variant y (@container (width > 1px)); @custom-variant dark (&:where(.dark, .dark *)); @custom-variant up (&[href^="../"]); @custom-variant p (&~.q);
@theme inline { --spacing-0\\.5: 2px; --w-1\\/2: 50%; --font-x: "A B", sans-serif; }
@utility tab-* { tab-size: --value(--tab-*, integer); margin: calc(theme(spacing.4) * -1) theme(spacing.2); width: calc(var(--spacing) * --value(integer) / 2); --y: --value(number, [*]); --z: min(--value(integer),2px*3); font: theme(--t)/1.5 x; inset: calc(2*theme(--w)/3); top: theme(--a)*2 theme(--a) * (1px + 2px) theme(--a)/(2px); }
a { --empty: ; --tw: var(--e,) var(--e,/*!*/ /*!*/); aspect-ratio: 1 / 1; } @theme { --color-*: initial; --x: a,*b; --bg-x: url(fonts/a%20b.woff2?v=1#x); @keyframes burl { to { left: 0; } } } *, .x > *, :not(*) { margin: 0; }
/* in @layer base, don't reach for the app's own reset; url(img/hero.jpg) and ../x.css went (see /docs/a.md, ../b.md), the users' ../x.css, (/) or ( / ), 1rem (~16px), (!important), "as in ../x.css" */
@namespace svg url(http://www.w3.org/2000/svg);
@layer base { .crumb::before { content: "/\\201C\\"" attr(data-x); } a[href="/invoices"] { color: var(--x); } }
@font-face { src: url("fonts/a%20b.woff2?v=1#x") format("woff2"),url( 'fonts/b.woff' )format("woff"); }
.i { background: url(img/bg@2x.png) no-repeat, url(data:image/png;base64,AA/+==), url(#grad), url(//cdn.example/x.png), url(); }
.j { background-image: -webkit-image-set(url(./img/bg.png) 1x, 'img/é2.png#x' 2x); background-image: image-set("img/bg.png" type("image/png") 1.5x, url(img/bg.png) type('image/svg+xml')); }
.k { background: url(\t"img/bg.png"\r\n); background: image-set(\r\n\t"img/bg.png"  96dpi type( "image/png" )\r\n\t,\r\n\t"img/bg.png" 2dppx, "img/bg.png" 30dpcm\r\n\t); }
.grain { background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Crect filter='url(%23n)'/%3E%3C/svg%3E"); }
.md\\:w-1\\/2:hover > .\\32xl\\:grid, .burl:not(.url):not(#url), [data-url], [url], [data-x=url], .-mt-1, .x > .image-set { --url: var(--url) var(--image-set) "url"; }
.z { margin: 0 50% 2em; background: image-set(url(./img/c.png) 1x); --i: url("data:image/svg+xml,<g>a\\
b</g>"); width: calc((100% - 2rem) / 3); color: #fff !important; @apply @sm:flex bg-[url(./img/c.png)] w-(--w)/50; }
.m { --a: 1 /* thème ... x */; /* it's (a), b */ /* background: url(old.png); */ color: red /* (AA) "x" */; b { c: d; } /* it's $1 !important */ }
.o { transform: translate(-50%,-50%)rotate(45deg); filter: blur(2px)brightness(1.2)drop-shadow(0 0 1px red); animation: page-burl 1s; content: attr(data-url) '$' "$1 $$"; font-family: Curlz MT; transition-name: file; }
.a:not(.b)~.c,.d ~ .e,.\\!mt-1\\.5,[class~="x"],[src="~x/y"],.file:hover,#file:focus,.\\[grid-area\\:a\\/b\\/c\\] { grid-area: a/b/c; @apply !flex !mt-1.5 !w-1/2; }
p{line-height:calc(1px)/2;grid-area:1/auto}p{font:calc(1px)/2}.w-1\\/full{left:0}.group-\\[x\\]\\/side{grid-area:1/auto;width:calc(calc(1px)/max(1/var(--x)));height:calc(calc((1px)/2)/var(--x))}
@media(min-width:40em)and (max-width:52em),(hover)or (hover:none){ a { left: 0 } }
@font-face { unicode-range: U+??,U+4??, u+0131; src: url(fonts/a.woff2)format("woff2")tech(variations); } @keyframes burl { to { left: 0; } } input[type=file]:hover::file-selector-button, a[href^="../"], [src='/a/b.png'], [href$=".pdf"], .file { grid-area: 1 / 2 / 3/auto; color: rgb(0 0 0 /50%) !important }
.q { @apply bg-[color-mix(in_oklab,var(--a)_10%,transparent)] w-[calc(var(--a)_*_2)] w-[calc(theme(--a)_-_(1px))] m-[theme(--a)_calc(1px)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--a)_20%,transparent)]; }
@page { margin: 1cm; @bottom-right { content: counter(page); } @top-left-corner { content: "x"; } }
.o { @apply [&:nth-child(2)]:flex [&_[data-x]:is(a)]:flex file:mr-4 content-['$'] !important; font: 1em/1.5 a; background: rgb(0 0 0 /var(--a)) !IMPORTANT ; }
.é { grid-template: [a] minmax(0, 1fr) [b] / auto; & + & { margin: -.5em } }
@media (400px <= width < 900px) { .k { inset: 0; border: theme(--w) solid var(--c) /* thin */ ; } }
.q::before { content: "\\201C" "..." "\\2192" "a . b" "/" "1/2" "File: " "a (/min)" "km/h, and/or" "see https://a.example/b/c" "Profile:x" "File:" "~5 min" "~" "Hey!..." "a!b" "Hey! See a.b" "in /docs/a"; } @scope (.a~.b) to (.c>[src^="../x"]) { b { left: 0 } } @supports selector(a~b) and (not selector([a="../x"])) { b { left: 0 } } [src$="../x"], a:not(.b):hover, :is(.a).b > c { width: calc(var(--a)*(1px + 2px)); color: color-mix(in oklab, var(--c) 50%, transparent); --y: var(--l,#fff) var(--d,#333); }
@media (min-width:1px)and (max-width:2px) { .s { background: url("data:image/svg+xml,%3Csvg fill='url(%23a)' stroke='url(#b)' filter='url(%23c)'/%3E"); } }
.n::after { content: counters(a, "/"); }p{color:red}b{color:red}
.l::after { content: "one \\\r
two" }
`;
  const { problems: none, files } = sheetPaths('a.css', css);
  assert.deepEqual(none, []);
  assert.deepEqual(files.map((f) => f.path), ['fonts/a b.woff2', 'fonts/b.woff', 'img/bg@2x.png', 'img/bg.png', 'img/é2.png', 'img/c.png', 'fonts/a.woff2']);
  assert.equal(files[0].ref, 'fonts/a%20b.woff2?v=1#x');
  assert.deepEqual(problems('\ufeff.a { color: red; }'), []);
});

test('the sheet an app is given names each file by ./, for a build may take a path without it for a package\'s', () => {
  const given = (css) => { const sheet = sheetPaths('a.css', css); assert.deepEqual(sheet.problems, [], css); return sheet.css; };
  for (const [css, to] of [
    ['a { b: url(img/x.png); }', 'a { b: url(./img/x.png); }'], ['a { b: url( "l.png" ) url(url.png?v=1#x) }', 'a { b: url( "./l.png" ) url(./url.png?v=1#x) }'],
    ['a { b: image-set("type.png" type("image/png"), url( r.png ) 2x), url(p/e.svg); }', 'a { b: image-set("./type.png" type("image/png"), url( ./r.png ) 2x), url(./p/e.svg); }'],
    ['a { b: url(p/a.png), url(p/a.png) image-set("a.png" 1x, "a.png" 2x) }', 'a { b: url(./p/a.png), url(./p/a.png) image-set("./a.png" 1x, "./a.png" 2x) }'],
    ['@container style(--x: url(p/e.svg)) { a { b: c } }', '@container style(--x: url(./p/e.svg)) { a { b: c } }'], ['@import /* base.css */ "base.css"; @import url( tokens.css ) print; @reference "tailwind.css"; a { b: url(x.png) }', '@import /* base.css */ "./base.css"; @import url( ./tokens.css ) print; @reference "./tailwind.css"; a { b: url(./x.png) }'],
    ['\ufeffa { b: url(x.png) }', '\ufeffa { b: url(./x.png) }'], ['a { b: url("a, b.png") }', 'a { b: url("./a, b.png") }'],
    // and nothing else is changed
    ...['a { b: url(./img/x.png); }', 'a { b: url(https://a.example/x.png) url(//a.example/x.png) url(#g) url() url("data:image/png;base64,eA=="); }', '@import url("./base.css");', '/* url(img/x.png) */', 'a { @apply bg-[url(./x.png)]; }\r\n', ''].map((css) => [css, css]),
  ]) assert.equal(given(css), to);
});

test('a url() or an image-set() names a font or an image in assets/, by a plain path', () => {
  const paths = ['../x.png', '/etc/x.png', 'a/../../x.png', 'a/../x.png', '%2e%2e/x.png', 'x%2f%2e%2e%2f%2e%2e/y.png', 'x%5c..%5cy.png', 'a%2fb/../../x.png', 'a.png?/../../x.png', 'a.png#/../../x.png', 'http:/../../x.png', 'http:../x.png', '#/../../x.png',
    'file:///etc/x.png', 'x~/etc/x.png', '~/x.png', '@/x.png', '@/../../assets/x.png', '!!../../evil.js!./x.png', 'evil.js!x.png', 'https://a.example/!!../evil.js!x.png', 'data:image/png,!!../evil.js!x.png', 'https://a.example/~p/x.png', 'https://a.example/%7ep/x.png', 'https://a.example/%7Ep/x.png', 'https://a.example/%21p/x.png', 'https://a.example/a/*b.png', 'HTTPS://x/a.png', 'Http://x/a.png', 'HTTPS://x/../../../x.png', 'https://x/../../../x.png', 'https://x/..', 'https://x/a/..?b', 'https://x/a/..#b', 'https://x/a%2f..%2f..%2fb.png', '//x%2F..%2Fb.png', 'https://x?../../x.png', '//x/../../x.png', '//../x.png', '//x!/etc/x.png', 'DATA:image/png,x', 'data:image/png,a/*b', 'data:image/png,!!evil.js!x.png', 'data:x.png', 'c:/x.png', '.hidden/x.png', 'x../y.png', 'x..png', 'a,/x.png', 'https://a.example/a,/x.png'];
  refuses(paths.flatMap((p) => [[`a { b: url(${p}); }`, LEAVES], [`a { b: url("${p}"); }`, LEAVES], [`a { b: image-set("${p}" 1x); }`, LEAVES], [`@font-face { src: url('${p}'); }`, LEAVES]]));
  refuses([
    ['a { b: url("//**/x.png"); }', LEAVES], ['a { b: url("https:///x.png"); }', LEAVES], ['a { b: url("a /etc/x.png"); }', LEAVES], ['a { b: url("https://a.example/x(.png"); }', LEAVES],
    ['a { b: url("..\\\\x.png"); }', LEAVES], ['a { b: url("\\2e\\2e/x.png"); }', LEAVES], ['a { b: url("a.png\\\n/../../x.png"); }', LEAVES],
    ['a { b: url(node_modules/a/b.svg); }', 'is in a folder that no check reads'], ['a { b: url("./img/Node_Modules/b.svg"); }', 'is in a folder that no check reads'], ['a { b: url(evil.mjs); }', 'is not a font or an image'], ['a { b: url(x); }', 'is not a font or an image'], ['a { b: image-set("evil.mjs" 1x); }', 'is not a font or an image'],
    ['@media print { a { @apply bg-[url(../x.png)]; } }', LEAVES],
    ['a { b: image-set("https://a.example/a(1).png" 1x); }', 'has a bracket in a name'],
    // Vite and Tailwind cut it by its commas and spaces when they do not see a quoted name end
    ...['"ab, /o.key , cd.png" 1x', '"a,b.png"', '"a b.png" 1x', '"a.png" 1x, url("a, b.png") 2x', 'url(a,b.png) 1x', 'url("https://a.example/a,b.png") 1x'].map((v) => [`a { b: image-set(${v}); }`, 'has a comma or a space in a name']),
    ...['"a.png" .5x', '"a.png"\n1x', '"a.png"\t1x', '"a.png"\r\n1x', '"a.png" .5dppx', '"a.png"\ntype("image/png")', 'url(a.png)\n1x', '"a.png" 1x\ntype("image/png")', '\u00a0"a.png" 1x', '"a.png" 1x\u00a0', '"a.png" 1x,\f"b.png" 2x', '"a.png"\u00a0, "b.png"', 'url(\u00a0"a.png")', 'url("a.png"\u00a0)'].map((v) => [`a { b: image-set(${v}); }`, 'is not a url() or an image-set() in the plain form']),
    // Vite looks for an image-set() in a string too, and cuts it by its commas
    ['a { b: url("data:image/svg+xml,<g>image-set(../x.png 1x)</g>"); }', LEAVES], ["a { b: url('data:image/svg+xml,<g>-webkit-IMAGE-SET(../x.png 1x)</g>'); }", LEAVES],
    ['a { b: image-set(url(img/x.svg) 1x); }', 'is an SVG'], ['a { b: image-set("img/x.SVG" 1x); }', 'is an SVG'],
    ['a { b: image-set(url("data:image/svg+xml,<g>url(../x.png)</g>") 1x); }', 'has data in it'], ['a { b: image-set(url(img/x.png) 1x, "data:image/png;base64,eA==" 2x); }', 'has data in it'],
    ...["'data:image/svg+xml,<svg fill=\"url(x.png)\"/>'", '"data:image/svg+xml,<g>u\\72l(x.png)</g>"', '"data:image/svg+xml,<g>rl(/etc/x.png)</g>"', '"data:image/svg+xml,<g>rl( \'/etc/x.png\')</g>"', "'data:image/svg+xml,<svg fill=\"URL(%27x.png%27)\"/>'", '"data:image/svg+xml,<g>im\\\nage-set(x.png 1x)</g>"', '"data:image/svg+xml,<g>u\\\nrl(x.png)</g>"', '"data:image/svg+xml,<svg href=\'../x.png\'/>"'].map((v) => [`a { b: url(${v}); }`, LEAVES]),
  ]);
});

test('a url() written any other way is refused, for one build at least follows it', () => {
  const form = 'is not a url() or an image-set() in the plain form';
  refuses([
    ['a { b: URL(x.png); }', form], ['a { b: url(x.png), xurlx(../x.png); }', form], ['a { b: url(x.png), url.x(../x.png); }', form], ['a { b: url (x"); }', form], ['a { b: url/**/(../x.png); }', form],
    ['a { b: url(theme(--p)); }', form], ['a { b: url(../x.png"); }', form], ['a { b: image-set(../x.png 1x); }', form], ['a { b: image-set("x.png"z ../x.png 1x); }', form], ['a { b: image-set(theme(--p) 1x); }', form], ['a { b: image-set("x.png" type("x, ../x.png ,image()") 1x); }', form], ["a { b: image-set(url(x.png) type('x, ../x.png') 1x); }", form],
    ['a { b: src("../x.png"); }', form], [':import("../x.css") { a: b; }', form], ['@media source("../..") { }', form],
    ['a { b: u\\72l(x.png); }', UNREAD], ['a { b: \\/*"*/url(../x.png)/*"*/; }', UNREAD],
    ...['rl(../x.png)', '(../x.png)', 'url(x.png)', 'image-set("x.png" 1x)', '@x'].map((v) => [`a { b: u/**/${v}; }`, 'is joined to what is before the comment']), ['a { b: theme(--u)/**/rl(../x.png); }', 'is joined by a build'], ['a { b: u/**/calc(1px); }', 'is joined to what is before the comment'], ['@media(a)rl (b) { }', 'is joined by a build'],
    // Tailwind up to 4.3.3 passes over what follows a backslash in a comment, and runs the @plugin
    ...['/*{} @plugin "x"; \\*/', '.a { b: u/* \\*/ ; }', '@source /*\\*/ not /*k*/ "../../..";'].map((v) => [v, 'does not end for every build']), ...['/* @plugin "../x.mjs"; */', '/* @plugin"x" */', "/* @config '../x.mjs' */"].map((v) => [v, 'is a comment that runs a script']),
    ['a { b: theme(--u)rl(../x.png); }', 'is joined by a build'],
    // the optimiser gives perurl( for the first, and Tailwind url( for the second
    ...['rgb(205 133 63)rl(x.png)', 'color-mix(in oklab,url 50%,currentcolor)(x.png)', 'color-mix(in oklab,url 50%,currentcolor)+(x.png)', 'color-mix(in oklab,var(--q)rl(x.png) 50%,red)', 'hsl(1 2% 3%)url(x.png)', 'x(1)image-set("x.png" 1x)', 'rgb(1 2 3)varx', '--alpha(--url)+(x.png)'].map((v) => [`a { --x: ${v}; }`, 'is joined by a build']),
    ...['*x 50%,red', 'x 50%,*x', 'x 50%,u*', 'u*,x'].map((v) => [`a { --x: color-mix(in oklab,${v}); }`, 'a value, and may make a comment mark']), ['a { --x: var(--y,*x); }', 'starts a value'], ['a { --x: u/var(*x); }', 'starts a value'],
    // no part of a path that leaves, however its url( comes about
    ...['x(../y)', 'x(..\\/y)', 'x(\\.\\./y)', 'x(\\../y)', 'x(./y)', '..', '. ', '.)', 'x(%2ey)', 'x(%2Fy)', 'x(%5Cy)', 'x(..\\\\y)', 'x(\\.\\.)', 'x(\\./y)', 'x(%\\32 fy)', `x(%2f${'y'.repeat(40)})`].map((v) => [`a { --x: ${v}; }`, /every build reads alike|a part of a path that leaves/]),
    ...['x("../y")', 'x("\\2e\\2e/y")', 'x("a/..\\/y")', 'x("a/..\\\\y")', 'x( "/etc/y")', 'x(a,"/etc/y")', 'x("\\2F etc/y")', 'x("file:///y")', 'x("%2ey")', 'x("%2Fy")', 'x("%5cy")', 'x(" /etc/y")', 'x("\\\\\\\\etc")', 'x("FILE:y")', 'x("/y")', 'x(" /y")', 'x(a,"/y")', '"x)/etc/o.png"', '"\\\\\\\\etc\\\\\\\\o"', 'x("f\\69le:y")'].map((v) => [`a { --x: ${v}; }`, 'a part of a path that leaves']),
    // from the disk's root, after any mark, and in a bracket that is not an attribute's
    ...['x(1 "/etc/o.png")', '["/etc/o.png"]', '["../o.png"]', '[b="../o.png"]', '"/etc/o.png"', "'/.env'", 'x(+/etc/o.png)', 'x(1 /etc/o.png)', 'x(1 /etc/o)', 'file:etc/o.png', 'x(FILE:/o.png)', 'x(f\\69le:y)', 'x(1 /\\65tc/o)', 'FILE:o', '[c="../o.png"]'].map((v) => [`a { --x: ${v}; }`, /every build reads alike|a part of a path that leaves/]),
    ['a { b: [c="../o.png"] }', 'a part of a path that leaves'], ['@media (a="../o.png") { }', 'a part of a path that leaves'], ['a["../o.png"] { }', 'a part of a path that leaves'], ['@layer +/etc/o', 'a part of a path that leaves'],
    ...['~', '%7E', '%21'].map((c) => [`a { b: url("data:image/svg+xml,<g>${c}p/x.png</g>"); }`, LEAVES]),
    // css-loader drops all before the last ~ or !, and looks for the rest among packages and in the app
    ...['~p/o.png', 'a~p', 'a\\~p', '~.p', '~5/o.png', 'a!p/o.png', 'x(1!p.png)', 'a!!p/o.png', 'a!p/o', 'a!p\\\\o', 'a!p.o', '~-p', '~_p', '"~p"', '"a!p/o.png"', 'x("a~p/o")', 'a%7ep', 'a%21p', '"a%7Ep"', '"a%21p"', 'url(~p/o.png)', '[b="~p/o.png"]'].map((v) => [`a { --x: ${v}; }`, /every build reads alike|a part of a path that leaves|plain path to a file/]), ['a { b: ~p }', 'a part of a path that leaves'],
    // and what stands before a { is no selector in most at-rules
    ...['@container style(--x: ~p/o.svg) { }', '@supports (b: f(~p/o.svg)) { }', '@custom-variant x (@container style(--x: ~p/o.svg));', '@custom-variant x (@container style(--x: [a="../o.png"]));', '@container style(--x: [a="../o.png"]) { }', '@media (a~p/o.svg) { }', '@layer a!b/c { }', '@supports selector(a) and (b: ~p/o.svg) { }', '@scope (a) { b { c: ~p/o.svg; } }'].map((css) => [css, 'a part of a path that leaves']),
    // and in a string anywhere in it, for a build finds a bracket or a quote there too
    ...["'x (/etc/o.png)'", "'rl( /etc/o.png )'", '"a,/etc/o.png"', `'x("/etc/o.png")'`, `"x('/etc/o.png')"`, '"a (file:/o.png)"', '"file:\\9 /etc/o"', "'x(\\2f etc/o.png)'"].map((v) => [`a { --x: ${v}; }`, 'a part of a path that leaves']),
    // Tailwind reads a comment in a custom property as text, and a bracket in it closes a function
    ...['theme(--u /* ) \\75rl(x.png) */)', 'theme(--u /* a, b */)', '--alpha(red /* / 50% */ / 5%)', 'a /* " */ b', "a /* ' */ b", 'a /* [ */ b', 'a /* } */ b', 'a /* \\75 */ b', 'a /* !important */ b', 'theme(--z /* image-set */)', 'a /* ../x */ b', 'a /* URL */ b', 'theme(--u /* ) */)', 'theme(--u /* ( */)'].map((v) => [`a { --x: ${v}; }`, 'is a comment in a custom property']),
    // what a comment holds comes out when a build takes its start for something else
    ...['url(../x.png)', 'url( ../x.png)', 'rl(../x.png)', "+( '../x.png')", 'x(a, "../x.png" 1x)', '\\75rl(\\2e\\2e/x.png)', 'x(%2e%2e/x.png)', 'x(a/\\2e\\2e/x.png)', 'x(/etc/x.png)', 'x("/etc/x.png")', 'x(a "/etc/x.png")', 'x(a~p/x.png)', '"a!p/x.png"', 'x(a%7ep)', 'x(a%21p)', 'x(a,"../x")', "x(a,'../x')", "'~p'", '( ~p)', '" /etc/x"', 'x(file:/x.png)', '@import "../x.css"', '@import url("/etc/x.css")', '@reference "../x.css"'].flatMap((v) => [[`/* ${v} */`, 'is a comment with a path'], [`a { /*! ${v} */ b: c; }`, 'is a comment with a path']]),
    // Tailwind cuts a value there, and leaves open what was to be closed after it
    ...['"!important"', '"a !important b"', '"a !IMPORTANT b"', 'x(1 !important)', '1 !important 2', 'a !important, b', '1 !important/**/2', '[a !important]', '1 !important !important', '1 !IMPORTANT 2', '1\\!important 2'].flatMap((v) => [[`a { b: ${v}; }`, 'Tailwind drops what follows'], [`a { --x: ${v} }`, 'Tailwind drops what follows']]),
    // Tailwind up to 4.2.2 gave a shadow its colour by a replacement, where $' is all that follows
    ...["0 0 u$'rl$'(x.png)", '0 0 a$&b', '0 0 a$`b', '0 0 a$$b', "0 0 a\\$'b'", "'$'", "'a$&b'", '"$$"', "theme(--z,'$')"].map((v) => [`@theme { --shadow-x: ${v}; }`, /written as what stands beside|every build reads alike/]), ["a { b: u$'rl$'(x.png); }", 'written as what stands beside'], ["a { b: theme(--z,'$'); }", 'written as what stands beside'],
    // an @apply is read as the classes it holds
    ...["shadow-[0_0_u$'rl$'(x.png)]", "shadow-[0_0_'$']", 'bg-[+url(_/etc/o.png)]', 'bg-[image-set("x.png")]', "[b:x('_/etc/o.png')]", 'w-[calc([)x])]', 'bg-[../o.png]', 'bg-[url(_/o.png)]'].map((v) => [`a { @apply p-1 ${v}; }`, /holds a class that names a file|closes nothing that is open|every build reads alike/]),
    // Tailwind takes any name for a property's there, though it finds no such class in a text
    ...['[x1:url(./x.png)url(#g)]', "[x1:x('_/etc/o.png')]", '[a_b:url(p/x.png)]', '[a.b:url(p/x.png)]', '[aB:url(p/x.png)]', '[-1:url(p/x.png)]', '[--:url(p/x.png)]', '[a(b:url(p/x.png)]', '[a+b:url(p/x.png)]', 'hover:[x1:url(p/x.png)]'].map((v) => [`a { @apply p-1 ${v}; }`, /holds a class that names a file|closes nothing that is open|every build reads alike|never closed|is inside a/]),
    // the bracket of a class, not of an attribute
    [`a { @apply content-['../y']; }`, 'a part of a path that leaves'], [`a { b[c="../${'x'.repeat(90)}"]; }`, /: "\.\.\/x{73}\.\.\. holds a part/],
    // Tailwind writes a value of @theme, and a fallback, where a function stood
    ...['url', 'a url', 'a,xurl', '1 URL 2', 'image-set', '-webkit-image-set', 'var(--y,url)'].map((v) => [`@theme { --x: ${v}; }`, 'holds the name of a function that opens a file']), ['a { b: theme(--z,burl); }', 'holds the name of a function that opens a file'], ['a { b: var(--z,burl); }', 'holds the name of a function that opens a file'], ['a { b: --alpha(burl); }', 'holds the name of a function that opens a file'], ['a { b: color-mix(in oklab, (url) 1%, currentcolor); }', 'holds the name of a function that opens a file'],
    // after a colour, and after a value of the theme, an optimiser and Tailwind write a name together
    ...['rgb(205 133 63)theme(--u)', 'theme(--url)translate(x.png)', 'color-mix(in oklab,url 50%,currentcolor)translate(x.png)', 'x(1)y(2)', 'rotate(1deg)scale', 'x(1)and (2)', 'x(1)or', '--alpha(--url)rotate(1deg)', 'var(--url)calc(1px)', 'color-mix(in oklab,rgb(0 0 0)var(--b) 50%,red)'].map((v) => [`a { --x: ${v}; }`, 'is joined by a build']),
    // the optimiser undoes an escape in a string, and Vite follows a url( there
    ...['\\75rl(x.png)', 'u\\rl(x.png)', 'u\\\nrl(x.png)', '\\000075 rl\\28 x.png)', 'image\\2d set(x.png)', '\\2f *', '\\40import', 'URL(x.png)'].map((v) => [`a { b: "${v}"; }`, 'holds what a build may take for CSS']), ['@utility z-* { b: --value([*])rl(../x.png); }', 'is joined by a build'], ['a { b: theme(--url)(../x.png); }', 'is joined by a build'],
    ...['theme(--url).(../x.png)', 'theme(--url)*(../x.png)', 'theme(--url)+-(../x.png)', '--theme(--url)/**/.(../x.png)', '--value([*]).(../x.png)', 'theme(--x).url(x.png)', 'theme(--zz,u)%image-set("x.png" 1x)'].map((v) => [`@utility z-* { b: url(#g), ${v}; }`, /is joined by a build|every build reads alike/]), ['a { b: theme(--url)*(x.png); }', 'is joined by a build'],
    ...['theme(--zz,)', 'theme(--zz, )', 'theme(--zz,/**/)', '--theme(--zz,)', 'theme(--y,theme(--zz,))'].map((v) => [`a { --x: u/${v}*x; }`, 'may give nothing']), ['a { @apply [--b:u/theme(--zz,_)*x]; }', 'may give nothing'], ...['@theme { --e:/**/; }', '@theme inline { --e: }', '@theme { --a: b; --e: ; }'].map((v) => [v, 'may give nothing']),
    // Tailwind gave --a: url(...) for u/theme(--zz,*) in one rule and a value that ends the comment in the next
    ...['/x', 'x, /x', 'x(/x)', 'theme(--zz, /x)', 'theme(--zz, theme(--y,/x))', '*x', 'theme(--zz,*x)', 'u/--theme(--zz, *x)'].map((v) => [`a { --x: ${v}; }`, 'starts a value']), ['a { @apply [--b:*theme(--zz,_/rl(../x))]; }', 'starts a value'], ['@theme { --x:/**/ /x; }', 'starts a value'],
    ...['2*;', '2*', '2* /**/ ;', 'theme(--zz, 2*) /x;', 'theme(--zz, 2* );', '--theme(--zz, 2*);', 'u/;', 'u /', 'theme(--zz,u/)*x;', 'f(u/, x);'].map((v) => [`a { --x: ${v} }`, 'ends a value']), ['a { @apply [--b:theme(--zz,2*_)/rl(../x)]; }', 'ends a value'],
    ...['2*/x', '2*/**//x', 'u//**/*x', 'u//*k*//*k*/*x'].map((v) => [`a { --x: ${v}; }`, 'makes a comment mark']),
    ['@utility z-* { b: 2*--value([*]); }', 'touches'], ['@utility z-* { b: --value([*])/x; }', 'touches'], ['@utility z-* { b: 2 *--modifier([*]); }', 'touches'], ['@utility z-* { b: --modifier([*])/**//x; }', 'touches'], ['@utility z-* { b: u/--value([*]); }', 'touches'], ['@utility z-* { b: u/--modifier([*]); }', 'touches'], ['@utility z-* { b: --value([*])*x; }', 'touches'],
    ...['theme(--u)rl(../x.png)', '--theme(--u)rl(../x.png)', "theme(--i)/**/-set('../x.png'_1x)", 'theme(--url)(../x.png)', 'x_theme(--u)rl(../x.png)'].map((c) => [`a { @apply p-1 bg-[${c}]; }`, 'is joined by a build']),
    ...['x(1?)', 'x?y', 'x? ', 'u+??(x.png)', '??/x'].map((v) => [`a { b: ${v}; }`, UNREAD]), ['a { b: /* url(x.png) */ 1; }', 'is a comment inside a rule'], ...['--x:|{c:d}/*url(../x.png) k*/url(#g)', '--x: { }', '--x: a { }', '/*k*/ --x: { b: c }'].map((v) => [`a { ${v} }`, 'is a block in a custom property']), ['a { b: "url(../x.png)"; }', 'holds what a build may take for CSS'], ['a { b: "image-set(\'../x.png\' 1x)"; }', 'holds what a build may take for CSS'],
    ['/*# sourceMappingURL=../../x.map */', 'names a source map'], ['/*# sourceMappingURL=data:application/json;base64,e30= */', 'names a source map'],
  ]);
  assert.deepEqual(problems('.a { }\n/*# sourceMappingURL=a.css.map */'), []);
});

test('an @import names a sheet that is copied beside it, and a package the app declares', () => {
  // Vite opens one it does not find from the folder it runs in, and a build with a baseUrl from there
  const beside = 'names a sheet that is not copied';
  refuses(['./mockups/m/assets/evil.css', './evil.less', './x', './Tokens.css', './vendor/tokens.css', './fonts.css', './base.css/x.css'].flatMap((p) => [[`@import "${p}";`, beside], [`@import url(${p});`, beside], [`@reference "${p}";`, beside]]));
  const given = (css, app) => sheetPaths('a.css', css, app).problems.join();
  assert.notDeepEqual(problems('a { b: calc(1px)_w }'), []); // a space in an @apply alone
  assert.match(given('@import "tokens.css";', { sheets: ['base.css'] }), /names a sheet that is not copied/);
  assert.equal(given('@import "base.css"; @reference "./base.css";', { sheets: ['base.css'] }), '');
  const packages = ['a', '@me/b', 'normalize.css'];
  for (const css of ['@import "server/x.css";', '@import url("private.json");', '@reference "@me/a";', '@import "@me/a/b.css";', '@plugin "seed";', '@config "seed.js";', '@import "A";', '@plugin "tailwindcss-animate";']) {
    assert.match(given(css, { packages }), /is of a package that the app's package\.json does not have/, css);
    assert.equal(given(css), '', css);
  }
  assert.equal(given('@import "a"; @import url(a/x.css); @import "@me/b/x.css"; @reference "normalize.css"; @plugin "@me/b"; @config "a"; @import "https://x.example/y.css"; @import "tailwindcss/theme"; @reference "tailwindcss"; @import "tailwindcss" source(none);', { packages }), '');
});

test('an @import names a sheet beside it or a package, and a @plugin or a @config a package only', () => {
  const sheet = 'does not name a stylesheet beside it or a package';
  refuses([
    ...['../x.css', '/etc/x.css', './x.svg', 'x.svg', '@/../.env', '.env', 'data:text/css,a', './a#b.svg', 'a/../../x.css', '~x/y.css', 'x.css!y', 'file:///x.css', 'x../y.css', './x../y.css', 'app/mockups/m/assets/evil.css', '//etc/x.css', '//etc/../x.css', 'HTTPS://x/y.css', 'https://x/../../../y.css', 'https://../y.css', 'https://x/%2E%2E/y.css', 'https://x/%2e%2e/y.css', 'https://x%2f..%2f..%2fy.css', 'app/x.css/y.css', 'app/m', 'app/m/x.css', '@me/app/m/x.css', 'app/theme'].flatMap((p) => [[`@import "${p}";`, sheet], [`@import url(${p});`, sheet], [`@import url("${p}") print;`, sheet], [`@reference "${p}";`, sheet]]),
    ['@import ,"./x.css";', 'does not start with a path'], ['@import "a.css" "../x.css";', 'names more than one file'], ['@import "a.css" url(../x.css);', 'names more than one file'], ['@import"../x.css";', UNREAD],
    ['@IMPORT "../x.css";', UNREAD], ['@reference "a.css" "../x.css";', 'does not name one stylesheet'],
    ...['plugin', 'config'].flatMap((at) => ['"./evil.mjs"', '"../evil.mjs"', '"/tmp/evil.mjs"', '"pkg/../../evil.mjs"', '"app/mockups/m/assets/evil.mjs"', '"app/evil"', '"@me/app/evil"', '"@me/"', '"pkg../evil.mjs"', '"pkg.."', '"@/evil.mjs"', '"file:///evil.mjs"', '"data:text/javascript,1"', '"evil.png"', '""', 'xevil.mjsx', '"a" "./evil.mjs"', '"a" x', ''].map((p) => [`@${at} ${p};`, 'is not the name of a package in quotes'])),
    ...['b: from-folder(c, "x")', 'b: "../c"', 'b: "/c"', 'b: a/c', 'b: c\\/d', 'b: ".."', 'b: "\\2e\\2e"'].map((o) => [`@plugin "a" { ${o}; }`, 'gives a plugin a path']),
    ['@plugin "a" { b { c: d; } }', 'has a block in it'], ['@plugin "a" { @plugin "b" { c: d; } }', 'has a block in it'],
    ['@plugin\\../evil.mjsx;', UNREAD], ['@layer a\\/*"*/;@plugin "../evil.mjs";/*"*/', UNREAD],
    ['a { b: c @plugin "../evil.mjs"; }', 'is not at the start of a rule'], ['@layer @media x;', 'is not at the start of a rule'], ['@custom-variant x (@import "x.css");', 'is not at the start of a rule'], ['a { b: "@plugin \'../evil.mjs\'"; }', 'holds what a build may take for CSS'], ['a { b: "/* Badge */"; }', 'holds what a build may take for CSS'], ['a { b: "Badge */ c"; }', 'holds what a build may take for CSS'],
    ['@value u: x; a { b: url(u.png); }', 'is not an at-rule on the list'], ['.a { composes: b from "../x.css"; }', 'does nothing in a mockup'], ['.a { _composes: b from "x.css"; }', 'does nothing in a mockup'], ['@use "../x";', 'is not an at-rule on the list'],
    ['.a { color: var(--b from "../x.css"); }', 'names a sheet'], [".a { color: var(--b from/**/'x.css'); }", 'names a sheet'],
  ]);
});

test('a package is not one of the folders the mockup is in, for an app may look there first', () => {
  const own = (css) => sheetPaths('a.css', css, { folders: ['', 'app', 'mockup'] }).problems;
  for (const css of ['@import "mockup/evil.css";', '@import "mockup";', '@import url("MockUp/evil.css");', '@import "app/evil.css" print;', '@reference "mockup/evil.css";', '@plugin "mockup";', '@config "app";']) assert.ok(own(css).some((p) => p.includes('a folder the mockup is in')), css);
  assert.deepEqual(own('@import "x/mockup.css"; @import "https://mockup/a.css"; @plugin "x";'), []);
});

test('Tailwind scans the app\'s components and pages, and no other text', () => {
  const all = 'has no source(none)';
  const other = 'scans something other than ../components and ../pages';
  refuses([
    ['@import "tailwindcss";', all], ['@import "tailwindcss/utilities.css" layer(utilities);', all], ['@import url(tailwindcss);', all], ['@import "TailwindCSS";', all], ['@tailwind utilities;', all],
    // Tailwind sees a source() after a plain space only, and in no bracket
    ...[' supports( source(none))', ' layer( source(none))', ' ( source(none))', ' theme(static)\tsource(none)', ' theme(static)\nsource(none)', ' theme(static)/**/source(none)', ' source( none )', ' screen source(none)', ' source(none)x', 'source(none)', ' layer(a) layer source(none)', '\tlayer(a) source(none)', ' source(none) layer(a)'].map((r) => [`@import "tailwindcss"${r};`, all]), ['@import url(tailwindcss) source(none);', all], ['@tailwind utilities\tsource(none);', all], ['@tailwind\nutilities source(none);', all], ['@tailwind utilities (source(none));', all],
    ['@import "./x.css" source(none);', 'names more than one file'],
    ['@import "tailwindcss" source("..");', 'scans something other than'], ['@import "tailwindcss" source("/etc");', 'scans something other than'], ['@import "tailwindcss" source(none) source("..");', all], ['@import "tailwindcss" source("../components/.{.,x}");', 'scans something other than'],
    ['@source "../locales";', other], ['@source "..";', other], ['@source "../components/../locales";', other], ...['a/*', '*', 'a/*/', 'x*', '*.*', '**/*.*', '**x', 'a.png', '**/*.PNG', '*.{html,png}', '*.{woff2,js}', 'a.p{ng,x}', '{a,b}*', ...['woff', 'woff2', 'ttf', 'otf', 'eot', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'ico', 'cur'].map((e) => `*.${e}`)].map((v) => [`@source "../components/${v}";`, 'may scan a picture']), ['@import "tailwindcss" source("../components/*");', 'may scan a picture'], ['@source "../components/{..,x}/locales";', other], ['@source "../componentsx";', other], ...['.{.,x}/a', '{.,x}{.,x}/a', '{.,x}./a', '{x,.}./a', 'a{.x,y}/b', 'a{x,.y}/b', '.{.,x}/.{.,x}/m/node_modules/y', 'a/{..}/b', '{a,.{.,}}', '.git', '{a,}', '{1..3}', '/etc'].map((d) => [`@source "../components/${d}";`, other]), ['@source xlocales x;', other],
    ['@source inline("bg-[{u,x}rl(../x.png)]");', 'lists a class with a bracket'], ['@source inline("[b:u\\72l]");', 'lists a class with a bracket'], ['@source inline("[b:u/*x]");', 'lists a class with a bracket'], ['@source inline("[b:u/{*x,y}]");', 'lists a class with a bracket'],
  ]);
  assert.deepEqual(problems('@tailwind base; @tailwind utilities source(none);'), []);
});

test('what no build is sure to read alike is refused, with its line, and nothing after it is read', () => {
  assert.deepEqual(problems('.a { }\n.b { c: \\"; }\n@import "../x.css";'), ['a.css:2: "\\"; } @import "../x.css";" is not CSS that every build reads alike']);
  refuses([
    ['a { b: "x\n; } @import "../x.css"; c { d: "; }', UNREAD], ['a { b: "', UNREAD], ["a { b: 'x", UNREAD], ['/* open', UNREAD], ['a { b: c\fd; }', UNREAD], ['a\u00a0b { }', UNREAD], ['a { b: \u0000; }', UNREAD], ['<!-- @import "x.css"; -->', UNREAD], ['--> a { }', UNREAD], ['<!-- a { }', UNREAD], ['a { b: `x`; }', UNREAD],
    ['a { b: (c; }', 'is inside a ( or a ['], ['a { b: (c { }', 'is inside a ( or a ['], ['a { b: [c;d]; }', 'is inside a ( or a ['], ['a { b: [c{d:e}]; }', 'is inside a ( or a ['], ['a { b: [c); }', 'closes nothing'], ['a { } }', 'closes nothing'], ['a { b: c;', 'is never closed'], ['a { b: (c', 'is never closed'],
  ]);
});

test('each part of the lists of what is let through and of what is refused counts', () => {
  for (const type of 'woff woff2 ttf otf eot svg png jpg jpeg gif webp avif ico cur PNG'.split(' ')) assert.deepEqual(problems(`a{b:url(x.${type})}`), []);
  assert.deepEqual(problems(`a{b:url("data:image/svg+xml,%3Crect fill='url(#a)'/%3E")}`), []);
  for (const css of ['@source "../../x/../components";', '@source "x/../components/a";', 'a{b:url(x.png.txt)}', `a{content:"@config 'x'"}`, `a{content:"@reference 'x'"}`, `a{content:"@source 'x'"}`,
    'a { b: COLOR-MIX(in srgb, red, red)rgb(1 2 3) }', 'a{b:"/ETC/x"}', 'a{content:"\\75\r\nrl(x)"}', 'a{content:"u\\\r\nrl(x)"}', '@import "tailwindcss/theme-x.css";', '@import "tailwindcss/themes";', 'a{b:c/* image-set(x) */}', 'a{b:c/* URL(x) */}'])
    assert.notDeepEqual(problems(css), [], css);
  assert.notDeepEqual(sheetPaths('a.css', '@plugin "my-tailwindcss";', { packages: [] }).problems, []);
});
test('a large hostile sheet is read in a moment', () => {
  const n = 100000;
  for (const css of ['image-set('.repeat(20000), `a{b:${'image-set("a.png" 1x,'.repeat(5000)}`, 'url('.repeat(50000), `a{b:"${'\\'.repeat(100001)}`, `@import ${'"a" source(none) '.repeat(5000)};`, '@'.repeat(50000), '/*'.repeat(50000), 'a{b:url(/x)}\n'.repeat(100000),
    `a{b:${'-'.repeat(n)}%(x)}`, `a{b:${'- '.repeat(n)}%(x)}(`, `a{b:url(${' '.repeat(n)}x`, `a{b:"${'!'.repeat(n)}"`,  `${'a{'.repeat(n)}`, `@import "a" ${' '.repeat(n)}"`, `@source ${' '.repeat(n)}x;`, `@layer ${'a,'.repeat(n)};(`, `a{b:${'x'.repeat(n)}(`, `a{b:${'('.repeat(n)}`, `/*${'('.repeat(n)}*/a{b:/etc/x}`, `@supports ${'('.repeat(n)}selector(${' ~a/b'.repeat(n)}`, `a{b:${'/+'.repeat(n)}`, `a{b:${'?'.repeat(n)}`, `a{b:${'!important '.repeat(n)}`, `a{b:${'@plugin "a"{'.repeat(n / 5)}`, `${'@plugin "a"{'.repeat(n / 5)}`]) moment(css.slice(0, 30), () => assert.ok(problems(css).length, css.slice(0, 30)));
  for (const css of [`a{b:image-set(${'"a.png" 1x,'.repeat(n / 10)}"a.png" 1x)}`, 'a{b:c}/*k*/\n'.repeat(n / 10), `${'a{'.repeat(n / 10)}${'}'.repeat(n / 10)}`, `@source "../components${'/a'.repeat(n)}";`]) moment(css.slice(0, 30), () => assert.deepEqual(problems(css), [], css.slice(0, 30)));
  for (const text of [`bg-[calc(${'('.repeat(4 * n)}`, `bg-[calc(${'var('.repeat(n)}`, `bg-[calc(${'var()+('.repeat(2 * n)}`, `bg-[${'/+'.repeat(n)}]`, `bg-[${'x/y_'.repeat(n)}]`, `${'['.repeat(n)}url`, `${'-['.repeat(n)}url(`, `${'a-(--x'.repeat(n / 5)}(url`, `bg-[url${'-'.repeat(n)}(x)]`, `bg-[(${'x'.repeat(n)}`, `bg-[theme(${'_'.repeat(n)}x)]`, `bg-[theme(${',_'.repeat(n)}x)]`, `bg-[theme(x${'*_'.repeat(n)}x)]`, `bg-[${'url('.repeat(n)}`, `bg-[(${'"url("'.repeat(n / 5)}`, `bg-[(${'\\7'.repeat(n / 2)}`, `${'[a:'.repeat(n)}`, 'bg-[calc(1px)] '.repeat(n / 10), `bg-[${'url'.repeat(n)}@x]`, `bg-[(${'url-'.repeat(n)}]`, `bg-[${'src'.repeat(n)}(]`, `[&:${'image-set'.repeat(n / 5)}@(x)]:flex`, `bg-[${'x('.repeat(n)}]`, `bg-[(${'x'.repeat(99)}(`.repeat(n / 100)]) moment(text.slice(0, 30), () => classProblems('p', text));
  assert.equal(problems('a{b:url(/x)}\n'.repeat(100)).length, 20); // enough to act on
  assert.equal(classProblems('p', 'bg-[url(/x)]\n'.repeat(100)).length, 20);
});

test('a class in the mockup\'s text names no file but a plain one, for Tailwind makes CSS of it', () => {
  // each of these gave a url() or an image-set() in the output of Tailwind 4.3.4
  for (const c of ['bg-[url(../../../notes.txt)]', "bg-[url('../n.png')]", 'bg-[url(/a.png)]', 'md:hover:bg-[url(notes.txt)]', '[background:url(../a.png)]', '[--x:url(../a.png)]', '[-webkit-mask:URL(../a.png)]', "bg-[image-set('../a.png'_1x)]",
    'text-sm/[url(../a.png)]', 'bg-[red]/[url(../a.png)]', 'bg-(--x)/[url(../a.png)]', 'tab--[url(../a.png)]', '@[url(../a.png)]:flex', '@[url(../a.png)]/x:flex', 'supports-[background:url(../a.png)]:flex', '[@container_style(--x:url(../a.png))]:flex', 'p-[1px]"id="bg-[url(../a.png)]', "content-[']'_url(../a.png)]", 'content-["]"_url(../a.png)]', 'content-[`]`_url(../a.png)]', 'content-[\\]_url(../a.png)]', "content-['\\']'_url(../a.png)]", 'bg-[[x]_url(../a.png)]', 'bg-[\u00a0url(../a.png)]', `bg-[${'x'.repeat(5000)}_url(../a.png)]`,
    'bg-[theme(--u)rl(a)]', 'bg-[theme(--url)(a)]', "bg-[theme(--i)-set('a.png'_1x)]", 'bg-[theme(--ur)theme(--none,l(a))]', 'bg-[--theme(--u,(x))rl(a)]', '@[theme(--u)--theme(--rl)]:flex', '[background:u\\72l(a)]', 'bg-[\\75_rl(a)]', 'bg-[u\\000072l(a)]', 'bg-[u\\rl(a)]', 'bg-[u/**/rl(a)]', 'bg-[theme(--u)/**/rl(a)]', 'bg-[src(a.png)]',
    '[url(../a.png)]:flex', '[&:foo(url(../a.png))]:flex', '["*/{}a{b:url(../a.png)}"_&]:flex', '[/*_&]:flex', '[&_*/x]:flex', 'bg-[*/x]', '[--b:theme(--zz,2*)/rl(a)]', '[--b:theme(--zz,2*_)/rl(a)]', '[--b:*theme(--zz,/rl(a))]', '[--a:u/theme(--zz,*x)]', '[--a:u/theme(--zz,_*x)]', '[--a:theme(--zz,u/)*x]', '[--a:*theme(--zz,_/x)]', '[--a:theme(--zz,x*_)/u]', '[--a:*--alpha(--zz,/x)]', '[--b:*--theme(--zz,_/rl(a))]',
    'bg-(--x,url(../a.png))', 'bg-(image:--x,url(../a.png))', 'text-sm/(--x,url(../a.png))', 'bg-[red]/(--x,url(../a.png))', 'supports-(--x:url(../a.png)):flex', '@container/(--x,url(../a.png))', "bg-(--x,')'_url(../a.png))", 'bg-(--x,[)]_url(../a.png))', 'bg-(--x,theme(--u)rl(a))',
    '[background:urlx(a.png)]', '[--1:url(../a.png)]', '[--é:url(../a.png)]', '[--A_b:url(../a.png)]', "bg-[xurl('data:a/b,url(a.png)')]", "bg-['url(../a.png)']", "bg-[url('data:image/svg+xml,<g>image-set(../a.png_1x)</g>')]", 'bg-[theme(--ur)linear(a.png)]', 'bg-[theme(--url)-(a.png)]', 'bg-[1url-(a.png)]', 'bg-[url_(a.png)]', 'bg-[caurl(img/x.png)lc(1px)]', 'bg-[x\\75_rl(a.png)]', 'bg-[new(a.png)]', "[:import('a.css')]:flex", '[@media_f(a)]:flex', '[_@container_style(--x:~p/o.svg)_and_style(--y:&)]:flex', '[__@media_f(a)]:flex', '@[f(a)]:flex', '@[f(a)]/x:flex',
    "[@import_'a.css']:flex", "[@media_print{@import_'a.css'}]:flex", "[@\\69mport_'a.css']:flex", "[composes:a_from_'a.css']", "[@i\\6dport_'a.css']:flex", '[&:image-set(a)]:flex', '[&:src(a)]:flex', '[&:URL+(a)]:flex', 'bg-[\\75rl+(a)]', '[&_url_(a)]:flex',
    ...['+', '*', '|', '>', '.', '%', '\\_', '\\,', '\\+', '\\:', '\\/', '\\(', "\\'", '\u00a0', '\u0001', '+calc', '_+', 'é'].map((x) => `bg-[url(#a),url${x}(o)]`), 'bg-[1url-calc(o)]', 'bg-[x\\,(o)]', 'bg-[url(#a),theme(--zz,url)+(o)]', 'bg-[theme(--url)*calc(o)]', `bg-[theme(--zz,u)rl${'1'.repeat(40)}-calc(o)]`, `bg-[${'1'.repeat(200)}-calc(1px)]`, '[--a:u/theme(--zz,)*x]', '[--a:u/theme(--zz,_)*x]', '[--a:u/--theme(--zz,)*x]', '[&:url+(a)]:flex',
    'bg-red-500/[/**/rl(a)u/*]', 'bg-[u/*]', '[--x:l\\/**/\\75rl(a)]', 'bg-[-\\url(a.png)\\75rl(a)]',
    'bg-[color-mix(in_oklab,url_50%,currentcolor)(x.png)]', 'bg-[rgb(205_133_63)rl(x.png)]', '[--x:color-mix(in_oklab,*x_50%,red)]', '[--x:var(--y,*x)]', '[--x:u/var(*x)]', '[--a:*theme(--zz,/_x)]', '[--x:color-mix(in_oklab,u*,x)]', "bg-[url('data:image/svg+xml,<g>(x)</g>')]", "before:content-['\\75rl\\28x.png\\29']", 'before:content-["u\\rl\\28x.png\\29"]', "content-['\\2f\\2a']", "content-['\\40import']",
    'bg-[calc(../x)]', 'bg-[calc(..\\/x)]', 'bg-[calc(./x)]', 'bg-[theme(--zz,.)]', 'bg-[theme(--zz,..)]', "bg-[calc('\\2e\\2e/x')]", 'bg-[calc(%2Ex)]', 'bg-[calc(%2fx)]', 'bg-[calc(%5Cx)]', 'bg-[calc(a..\\\\x)]', "bg-[calc('_/etc')]", 'bg-[calc(\\\\x)]', 'bg-[calc(file:x)]', 'bg-[calc(FILE:x)]', 'bg-[calc(_/etc)]', "bg-[calc(_'/etc')]", 'bg-[calc(a,"/etc")]', 'bg-(--x,../y)', 'bg-linear-[]x)x"image\\-set(x.txt_1x)"calc(1px))]', 'bg-[]url(x.txt)]', 'bg-[var(--y,url)*(x.txt)]', 'bg-[url,calc(1px)]', 'bg-[urlx\u00a0(x.txt)]', 'bg-[calc((url)+1px)]', '[--x:url,calc(1px)]', 'bg-[red,url_red,calc(1px)]', 'bg-[--alpha(url/50%)]', 'bg-[red,URL,calc(1px)]', 'bg-[--alpha(--url)*(x.txt)]', '[--x:calc(1px)_image-set]', "[--x:url(#g)rl&<('x.txt'_1x)]:flex", 'bg-[url(#g),color-mix(in_oklab,url_50%,currentcolor)+(x.txt)]',
    // Tailwind 4.2.2 writes the text beside a $' where it stands, in a shadow and in what follows its /
    "shadow-[0_0_u$'rl$'(x.txt)]", 'shadow-[0_0_a$&b]', 'shadow-[0_0_a$`b]', 'shadow-[0_0_a$$b]', "shadow-[0_0_'$']", "shadow-lg/[x$'y]", "shadow-['$',0_0_x]", "group-[&$']/[x]:flex", '[&$`_`]:flex', '[&$&]:flex', '[https://a.example/b/c]:flex', '[https:_//a.example/b]', "[https://a.example/b'(x)]", '[x:_https://a.example/b]', "[box-shadow:0_0_'$']",
    // and a colour where its text first stands: a function with url in its name, and a url() that is data no more
    'shadow-[0url~p/o.svg_0_~p/o.svg,url(#a)]', 'shadow-[0urlx_0_x,url(#a)]', "shadow-[0url'x'_0_'x',url(#a)]", 'shadow-[0url\\_x_0_\\_x,url(#a)]', 'shadow-[0--urlx_0_x,url(#a)]', 'shadow-[0u\\rlx_0_x,url(#a)]', 'shadow-[0\\75_rlx_0_x,url(#a)]', 'shadow-[0url\\,x_0_x,url(#a)]', 'shadow-[0url\\2C_x_0_x,url(#a)]', 'shadow-[0\\.u\\rlx_0_x,url(#a)]', 'shadow-[0ur\\6C_x_0_x,url(#a)]', 'bg-[src\u00a0(o)]', 'bg-[sr\\c\\+calc(o)]', 'bg-[xurl(./o.png)]', 'shadow-[0url:x_0_:x,url(#a)]', 'shadow-[0/var(--url_ab)_0_\\_ab,url(#a)]', 'shadow-[0/var(--\\75rl_ab)_0_\\_ab,url(#a)]', 'shadow-[0/var(--URL_ab)_0_\\_ab,url(#a)]', 'shadow-[0/var(--image-set_ab)_0_\\_ab,url(#a)]', 'shadow-[0url\u00a0x_0_x,url(#a)]', "shadow-[0\\'urlx'x'_0_'x',url(#a)]", 'shadow-[0URLx_0_x,url(#a)]', 'shadow-[0image-setx_0_x,url(#a)]', 'bg-[url(data:image/png,~p/o.png)]', 'bg-[url(https://x.example/~p/o.png)]', 'bg-[url(data:image/png,%7ep/o.png)]', 'bg-[url(https://x.example/%21p/o.png)]',
    '[--x:~p/o.png]', '[--x:a~p]', '[--x:a\\~p]', '[--x:\\7e_p]', '[--x:~-p]', '[--x:~_p]', '[--x:~\\_p]', '[--x:~[id]/o.png]', '[--x:~5/o.png]', '[--x:a!p/o.png]', '[--x:1!p.png]', '[--x:a!p\\\\o]', '[--x:~P]', "[--x:'a~p/o']", '[--x:a%7ep]', '[--x:a%21p]',
    // one that does not start with ./ may be in a package
    'bg-[url(img/a.png)]', "bg-[url('img/a.png')]", 'bg-[url(a.png)]', 'bg-[url(_img/a.png)]', 'bg-[url(_./img/a.png)]', 'bg-(--x,url(img/a.png))',
    'bg-[url(_data:image/png;base64,eA)]', 'bg-[url(_https://x.example/o.png)]', "bg-[url('_data:image/png;base64,eA')]",
    // a _ is a space in a function but url alone, and the path is from the disk's root then
    'bg-[+url(_/etc/o.png)]', 'bg-[xurl(_/etc/o.png)]', 'bg-[\\>url(_/etc/o.png)]', 'bg-(--x,%url(o.png))', 'bg-[url(_/etc/o.png)]', 'bg-[url(_/_/etc/o.png)]', 'bg-[url(__/etc/o.png)]', 'bg-[+url(x.png)]', 'bg-[1/url(#g)url]', "bg-[url('_/etc/o.png')]", 'bg-[*url(o.png)]',
    // Tailwind up to 4.3.3 drops what stands before a bracket that closes nothing
    'w-[calc([)x])]', 'w-[([)/])*]', 'w-[calc(1px])]',
    'bg-[../../o.png]', "[--x:'../../o.png']", "[b:'/etc/o.png']", 'bg-[/etc/o.png]', 'bg-[x_/etc/o.png]', 'bg-[calc(+/etc/o.png)]', 'bg-[calc(1px_-/etc/o.png)]', 'bg-[calc(/\\_etc/o.png)]', '[--x:file:etc/o.png]', '[--x:file:o.png]', '[--x:FILE:o.png]', '[file://etc/o.png]', 'bg-[x_\\\\etc/o.png]', 'bg-[%2e%2e]', 'bg-["_/etc/o"]', "bg-[calc('x'/etc/o)]",
    // the scanner reads a class from the [ of an @[ that no variant follows, and only some spaces end a name
    'a@[background:url(../o.png)]:', 'a@[background:url(../o.png)]:\n', 'a@[background:url(../o.png)]:\u00a0x', 'a@[background:url(../o.png)]', '[--a\u00a0:url(../o.png)]', '[--a\u000b:url(../o.png)]', '[-:url(../o.png)]', '[-a-:url(../o.png)]',
    'w-[calc(theme(--url)+(1px))]', 'w-[theme(--x,calc(1px))+(1px)]', 'bg-[color-mix(in_oklab,red,blue)+(1px)]', 'w-[min(1px,--spacing(1)/)]', "[&_$'x']:flex", 'w-[calc(--alpha(--url)+(1px))]', "w-[calc(theme(--a,')')+(1px))]", 'bg-[color-mix(in_oklab,var(--url)*(1px),red)]']) {
    const [problem = 'passed', ...more] = classProblems('p.html', `<p>\n<b class="flex ${c} p-2">`);
    assert.match(problem, /^p\.html:2: the class \S*[[(]\.\.\. names a file, or calls what is not on the list/, c);
    assert.deepEqual(more, [], c);
  }
  for (const c of ['bg-[url(./img/a.png)]', "bg-[url('./img/a.png')]", 'bg-[url(#g)]', "bg-[url('data:image/svg+xml,%3Csvg%3E')]", "bg-[linear-gradient(to_right,rgb(0_0_0/50%),var(--a)),url('./img/a.png')]", 'bg-(--p)', 'bg-(image:--p)', 'w-[calc(var(--a)*(1px+2px))]', "before:content-['\\2192']", '[&:nth-child(2n+1):not(:has(a))]:flex', "[&[href^='a@b']]:flex", '[@supports_(display:grid)_and_(not_(display:x))]:flex', 'a-(b.url(x))', 'a/(f(x))', '{ [f(url(a))]: 1 }', 'w-[calc(100%-max(1px,2px))]', '[transform:translateX(1px)]', 'w-[calc((1px+2px)/2)]', 'w-[calc(2_*_(1px+2px))]', 'content-["/_(a)"]', '[k:v.url]', '[&_.url]:flex', "[&[data-url='url']]:flex", 'bg-[var(--url)]', "content-['url']", 'bg-[theme(--p)]', 'w-[calc(100%-theme(spacing.4))]', 'w-[calc(100%-(--spacing(4)))]', 'w-[calc(theme(a)_-_(2px*3))]', 'w-[calc(var(--a)-(var(--b)*2))]', 'a?[f(x)]:[g(y)]', '/[?@[\\]^`{|}~]/g,"").replace(/x/,f(y))', '@[f(x)]', '[@f(x)]', "after:content-['...']", "content-['a_(...)_b']", "content-['\\201C']", 'bg-[color-mix(in_oklab,var(--a)_50%,transparent)]', 'w-[calc(.5px*(1.5px))]', '[&_.w-1\\/2]:flex', "[&[href^='../']]:flex", "[&:is([href^='../'])]:flex", 'w-[calc(var(--a)+(var(--b)*2))]', '[a:b]:c,d(e)', "content-[counters(a,'/')]", 'bg-[repeating-linear-gradient(45deg,red,blue_10px)]', 'w-[calc(1px+calc(2px*2))]', 'w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]', 'w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]', 'h-[calc(100svh-var(--h)-(--spacing(4)))]', 'w-[calc(--spacing(4)*(1px+2px))]', 'w-[calc(max(1px,2px)*(var(--a)))]',
    "content-['~5_min']", "content-['~']", "content-['Hey!...']", '[&~p]:flex', '[&_~_.peer]:flex', 'data-[x~=a]:flex', '[color:red!important]', '!mt-[1.5px]', 'bg-[var(--cta-url)]', 'bg-[url(./_img/a.png)]', 'bg-[url(//x.example/o.png)]', '[url:a/b]', 'bg-[url:var(--hero)]', '[--url-of:var(--hero)]', '[--url2:var(--hero)]', 'bg-[var(--cta-url,red)]', '[--x:a-url_50%]', '[&:not(.url2)]:flex', "content-['your_url']", "content-['image-url:_(a)']", '[--x:~}]', '[--x:~-]',
    "content-['Profile:x']", "content-['File:']", 'content-["File:"]', "content-['File:_']", 'bg-[center_url(./img/x.png)]', 'bg-[light-dark(url(./img/a.png),url(./img/b.png))]', '[grid-area:1_/_2/auto]', 'w-[calc(calc((1px)/2)/var(--x))]', 'w-[calc(calc(1px)/max(1/var(--x)))]', "[grid-template:'a'_calc(var(--a)+(1px))]", 'w-[calc(theme(--a)_+(1px))]', '[note:)]', '/[)]:/',
    "before:content-['$']", "[content:'$']", 'content-["US$"]', 'grid-cols-[repeat(${n},1fr)]', "content-['/']", "content-['/_x']", 'row-[1/3]', 'grid-area-[1/2/3]', 'aspect-[16/9]', 'text-[13px/1.5]', 'text-[rgb(0_0_0/.5)]', 'text-[rgb(0_0_0_/0.5)]', 'text-[rgb(0_0_0_/var(--a))]', 'bg-[center_/_cover]', 'file:mr-[1px]', 'grid-cols-[[a]_1fr_[b]]', "font-['A_B']", 'a[href$="x"]', '[href$=".pdf"]', "[&[href$='.pdf']]:flex", "bg-[url('./img/a_b.png')]", 'bg-[image:url(./img/a.png)]', 'bg-[top/url(./img/a.png)]', 'bg-[url(./_o.png)]', 'a-[\\\\\\\\t', '[https://a.example/b/c.html#d](https://a.example/b/c.html)', '[http://localhost:3000/a]', 'x[e.$$typeof]:y', 'grid-cols-[repeat(2,minmax(0,1fr))]', 'style="background:url(../x.png)"', 'p-[1px]"style="background:url(../x.png)"', 'x = b[c]; url(x)', '^[a-z](url)[\\d(]', '/[\\s(]/', 'x = /[/*]/', '/[^-[(url(]/', '[@media(width>=1px)]:flex', '[@me](url)', 'x=[url(a)]', '[&_*]:flex', '[&>a:not(*)]:flex', '[&>*:not(a)]:flex', 'w-[calc(100%/theme(spacing.4))]', 'w-[calc(2*theme(spacing.4)/3)]', 'content-[\\ffffff]', 'w-[-(1px)]', 'w-[calc(100%-var(--a)*-1*(2px+1px))]', 'w-[calc(theme(a)_*_(1px+2px))]', '@[width>=calc(1px*2)]:flex', '[offset-path:ray(45deg)]', '[corner-shape:superellipse(2)]', 'w-[calc-size(auto,size)]', 'bg-[contrast-color(red)]', '[clip-path:shape(from_0_0)]', 'w-[calc(sibling-index()*1px)]', '[--x:var(--e,)]']) assert.deepEqual(classProblems('p', c), [], c);
  assert.equal(classProblems('p', 'mail a@[background:url(../o.png)]:').length, 1);
  for (const c of ['a@[b.example]: url(x)', 'a@[f(x)]: y', '@[(url(x))] y', '[- :url(x)]']) assert.deepEqual(classProblems('p.html', c), [], c);
  // the bytes of a picture may look like a class, so there one is refused only with a name in it that a
  // path can follow. A ../ counts by itself, so no path here has one but where it says so
  for (const c of ['bg-[url(p/o.png)]', '[a:URL(p/o.png)]', 'bg-[\\75rl(p/o.png)]', 'bg-[rgb(205_133_63)rl(p/o.png)]', 'bg-[theme(--ur)l(p/o.png)]', "bg-[theme(--i)-set('p/o.png'_1x)]", 'bg-[src(o.png)]', "shadow-[0_0_u$'rl$'(o.png)]", "shadow-lg/[u$'rl$'(o.png)]", 'bg-[red]/**/bg-[u/**/rl(o.png)]', `shadow-${'a'.repeat(50)}/[u$'rl$'(o.png)]`, '[a:\\75_rl(p/o.png)]', 'w-[calc(1px+\\75__rl(p/o.png))]', "[&_p]:shadow-[0_0_u$'rl$'(o.png)]",
    // the parts of a name with a comment between them, which another class may close
    'bg-[ur/**/l(p/o.png)]', 'bg-[im/**/age-set(p/o.png)]', '[a:u/*]', '[a:U/*]', '[a:r/*]', '[a:u))/*]', '[a:rl/*]', '[a:url/*]', '[a:urlx/*]', '[a:i/*]', '[a:im/*]', '[a:ima/*]', '[a:imag/*]', '[a:image/*]', '[a:image-/*]', '[a:image-s/*]', '[a:image-se/*]', '[a:image-set/*]', '[a:s/*]', '[a:sr/*]', '[a:src/*]',
    // the functions Tailwind writes an argument for, whatever part of a name that is
    'bg-[color-mix(in_oklab,ur_50%,currentcolor)l(/etc/o.png)]', "[a:color-mix(in_oklab,i_50%,currentcolor)mage-set('pkg/o.png'_1x)]", "bg-[color-mix(in_oklab,s_50%,currentcolor)rc('pkg/o.png')]", 'bg-[--alpha(ur/100%)l(/etc/o.png)]',
    // a path that leaves its folder in a function, by whatever name
    // postcss before 8.5.12 opens the source map that a comment names, wherever it is
    '[a:"/*#_sourceMappingURL=../o.txt_*/"]', '[a:"/*#_\\73ourceMappingURL=o.map_*/"]',
    '[a:f(../o.png)]', "[a:f('..\\\\o.png')]", '[a:f(\\2e./o.png)]', "[@value_a_from_'pkg/a.css']:flex",
    // a colour that is written as peru
    '[a:#cd853f/**/rl(p/o.png)]', '[b:*/RL(p/o.png)]', '[b:*/))rl(p/o.png)]', '[a:rgb(205_133_63))rl(p/o.png)]', "[composes:a_from_'p/a.css']", "[@i\\6dport_'a.css']:flex", "[@IMPORT_'a.css']:flex", "bg-[image-set('p/o.png'_1x)]"])
    assert.equal(classProblems('a.png', `\x89PNG\r\n\xff ${c}\x00`, { bytes: true }).length, 1, c);
  for (const c of ['bg-[f(x)]', '[a:f(x)]', "w-[a$'(x)]", 'w-[../x]', '[a:%(x)]', 'bg-[url(./o.png)]', '[a:f(x)url]', '[)rl4b-[x)', '[)url/b-[x)', '[a:xrl(x)]', 'shadow-lg bg-[x] [a:f(x)]', '[a:f(x)] shadow', '[a:rl)x(y)]', '[a:*rl(x)]', '[a:/rl(x)]', '[a:*/xrl(x)]', '[a:x/*]', '[a:l(x)/*]', '[a:u/x]', '[a:u*x(y)]', '[a:x/*url]', '[b:*/x(y)]']) assert.deepEqual(classProblems('a.png', `\x89PNG\r\n\xff ${c}\x00`, { bytes: true }), [], c);
  for (const c of [`[a:*/${')'.repeat(100000)}(`, `[a:/${'url'.repeat(100000)}`, `[a:/${'u)'.repeat(100000)}`, `[a:/u${')'.repeat(100000)}`, `/${'shadow'.repeat(50000)}`]) moment(c.slice(0, 20), () => classProblems('a.png', c, { bytes: true }));
  assert.match(classProblems('p', 'a-[('.repeat(10000))[0], /^p: has too many brackets inside brackets/);
});

test('a comment that a build runs or follows is refused', () => {
  // webpack's own CSS runs what is after webpackX: in a comment before a url(), and Vite follows a source map in a module
  for (const css of ['a { b: /* webpackX: f() */ url(./o.png); }', '/* webpackIgnore: true */ a { b: c; }', 'a { b: url(./o.png) } /*webpackAb:1*/']) assert.match(problems(css).join(), /webpack/, css);
  for (const end of [' =../o.map', '=../o.map', ' =o.map', '']) assert.match(problems(`/*# sourceMappingURL${end} */`).join(), /names a source map/, end);
  const [long, before] = [`[${'webpackA'.repeat(60000)}`, performance.now()];
  for (const bytes of [false, true]) classProblems('a.png', long, { bytes });
  sourceProblems('a.ts', long);
  assert.ok(performance.now() - before < 5000);
  assert.deepEqual(problems('/* built by webpack: see the readme */ a { b: c; }'), []);
  for (const c of ['[x1:/*_webpackX:f()*/url(./a.png)]', 'text-sm/[a]/*_webpackX:1*/', '//# sourceMappingURL =../o.map', '/*@sourceMappingURL\t=\t../o.map */', '//# sourceMappingURL=../o.map', '# sourceMappingURL=../o.map', '"//#\\tsourceMappingURL=x"', 'x //# sourceMappingURL=../o.map\u2028', '/*@\tsourceMappingURL=../o.map */']) assert.notDeepEqual(sourceProblems('a.ts', c), [], c);
  assert.notDeepEqual(classProblems('a.png', '[a:/*_webpackX:1*/url(./a.png)]', { bytes: true }), []);
  assert.notDeepEqual(classProblems('a.png', '[a:/*_webpackX:1*/b]', { bytes: true }), []);
});

test('a url() is of a kind that no build reads as a sheet, a page or a script', () => {
  // webpack reads a data: of a type it knows, a manifest's icons too; Vite and vue-loader ask a query what a file is
  for (const type of ['application/manifest+json', 'text/css', 'text/html', 'application/json', 'application/wasm', 'text/javascript', 'IMAGE/png', 'image/png+xml/x', 'x/image/png']) {
    assert.notDeepEqual(problems(`a { b: url("data:${type};base64,eyJ9"); }`), [], type);
    assert.notDeepEqual(classProblems('a.html', `bg-[url(data:${type};base64,eyJ9)]`), [], type);
  }
  for (const type of ['image/png', 'image/svg+xml', 'image/x-icon', 'font/woff2', 'application/font-woff', 'application/x-font-ttf', 'application/vnd.ms-fontobject', 'application/octet-stream']) assert.deepEqual(problems(`a { b: url("data:${type};base64,eyJ9"); }`), [], type);
  for (const query of ['x.less', 'v=1.css', 'vue&lang=js', 'vue', 'worker', 'url', 'v=1&lang=css', 'v=1.2.scss', 'a=1.css', 'raw']) assert.notDeepEqual(problems(`a { b: url("./a.cur?${query}"); }`), [], query);
  for (const query of ['', '#iefix', 'v=4.7.0', '#iefix&v=4.7.0', 'v=4.7.0#x', 'x1y2z3', 't=1623', 'Xy1Z', 'v=1.2.3-rc1', '-x9k2', 'x1y2z3#iefix']) assert.deepEqual(problems(`a { b: url("./a.woff?${query}"); }`), [], query);
});

test('a data: address and a string hold nothing that a build unpacks and follows', () => {
  const map = 'sourceMappingURL=data:application/json;base64,eyJ9';
  // Vite and source-map-loader look for a source map in the text, also in a string; the map beside a sheet may be a copied picture
  for (const css of [`a { content: "//# ${map}"; }`, `a { content: "\u2028//# ${map}\u2028"; }`, `a { b: url("data:image/svg+xml,\\\n//# ${map}\\\n"); }`, `a { b: url(https://x.example/a//#${map}); }`, 'a { content: "//# source\\4d appingURL=x.map"; }', '/*# sourceMappingURL=a.png */', '/*# sourceMappingURL=a.css.map */ a { content: "//# sourceMappingURL=a.css.map"; }']) assert.match(problems(css).join(), /source map|sourceMappingURL|take for CSS|plain path/, css);
  assert.notDeepEqual(classProblems('a.html', "before:content-['//#_sourceMappingURL=x.map']"), []);
  // postcss-svgo undoes what is escaped in an SVG and writes it in single quotes; Rspack asks a rule's test of the whole address
  const svg = (inside) => `a { b: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'>${inside}</svg>"); }`;
  for (const inside of ["<path d='&#39;),url&#40;&#46;&#46;/o.png'/>", "<path d='&apos;'/>", "<path d='%26#39;'/>", "<path d='&%2339;'/>", "<path d=%22'),url%28o.png%22/>", '<path d=%22%2e%2e/o.png%22/>', '<path d=%22%2E%2E/o.png%22/>', '<path d=%22/*%22/>', '<g>%73ourceMappingURL=x</g>', 'a.less?']) assert.notDeepEqual(problems(svg(inside)), [], inside);
  for (const inside of ["<path d='M0 0h9'/>", "<path fill='url(%23a)' d='M1.5.5'/>", '<text>a &amp; b &lt; c &gt; d</text>', '%3Cpath d=%22M0 0%22/%3E']) assert.deepEqual(problems(svg(inside)), [], inside);
  for (const path of ['data:image/png;base64,eyJ9.less', 'data:image/png;base64,eyJ9.less?a', 'data:image/png;base64,eyJ9.css#a', 'data:image/svg+xml,%40plugin %22a%22;//.less', 'data:image/svg+xml,<svg>.less', 'data:image/svg+xml,<svg>.less#a', 'data:image/svg+xml;x.less;base64,', 'x data:image/svg+xml,<svg>', 'data:image/png,x', 'data:font/woff2;base64,a%2eless']) assert.notDeepEqual(problems(`a { b: url("${path}"); }`), [], path);
  for (const path of ['data:image/png;base64,iVBORw0K+/a%3D%2B==', 'data:image/svg+xml;charset=utf-8;base64,PHN2', 'data:image/svg+xml;utf8,<svg></svg>', 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E', 'data:image/svg+xml,<svg></svg>#a', 'data:application/x-woff;base64,', 'data:application/vnd.ms-opentype;base64,']) assert.deepEqual(problems(`a { b: url("${path}"); }`), [], path);
  assert.match(problems('a { b: url("./a.woff?abcdef"); }').join(), /version/);
});

test('a string in a theme() is a plain path, for Tailwind 4 takes its quotes off', () => {
  const out = '--color-red-500 / 50%);background:\\\\75 rl(x);x:(c';
  for (const css of [`a { color: theme("${out}"); }`, `@media (width >= theme("${out}")) { a { b: c; } }`, `a { color: theme('--a / 1);composes:b;x:(c'); }`, 'a { color: theme(--a, "b\\\\63"); }', 'a { color: theme("--a}b{c:d"); }', 'a { color: theme("a / var(--b))"); }', 'a { color: theme("a / calc(1)"); }', 'a { color: rgb(from theme("a;b") r g b); }', 'a { @apply [color:theme("--a/50%);b:c;x:(c")]; }']) assert.notDeepEqual(problems(css), [], css);
  for (const c of ['[color:theme("--color-red-500/50%);b:c;x:(c")]', "bg-[theme('a/1);b:(c')]", "bg-[var(--x,theme('a;b'))]"]) assert.notDeepEqual(classProblems('a.html', c), [], c);
  for (const css of ['a { margin: theme("spacing.4") theme(\'spacing[2.5]\'); color: theme("colors.red.500 / 50%"); }', 'a { color: theme("--color-red-500 / var(--a)"); }', 'a { font: theme("fontFamily.sans", "Helvetica Neue"); }', '@media (min-width: theme("screens.md")) { a { b: c; } }', 'a { content: ")"; color: theme(--a); }']) assert.deepEqual(problems(css), [], css);
  assert.deepEqual(classProblems('a.html', "bg-[theme('colors.red.500/50%')] w-[theme(spacing.4)]"), []);
});

test('an @apply is read as Tailwind 3 reads it too', () => {
  for (const c of ['bg-[ur<alpha-value>(x.json)]/[l]', "bg-[s<alpha-value>('x.key')]/[rc]", 'text-[ur<alpha-value>(x)]', "[_x:var(--x_from_'pkg/x.css')]", "[_x:a_src('pkg/x.png')]"]) assert.notDeepEqual(problems(`a { @apply ${c}; }`), [], c);
});

test('what the import writes holds no label that Next.js reads as code', () => {
  for (const c of ['/* __next_internal_client_entry_do_not_use__ a=1;f() auto */', 'x __next_internal_action_entry_do_not_use__ {}', '"\\u005f_next_internal_client"', '"\\u005F_next_internal_client"', '"//# source\\u004dappingURL=x"']) assert.match(sourceProblems('a.ts', `a\n${c}`).join(), /^a\.ts:2: /, c);
});

test('an SVG as text is markup whose text and attributes hold no quote, and so ends in no url()', () => {
  // svgo takes elements out and postcss-svgo writes the rest between single quotes: u<metadata/>rl( is a url( then
  const svg = (text) => problems(`a { b: url("data:image/svg+xml,${text}"); }`);
  for (const text of ['<svg><style>.a{--x:im<metadata/>age-set(.<metadata/>./x.png 1x)}</style></svg>', '<svg><style>.a{b:u<g/>rl(#a)}</style></svg>', '<svg><g/>(<g/></svg>', '<svg>@a</svg>', '<svg>\u2028%21</svg>', '<svg>\u2028%5c</svg>', '<svg><!-- a --></svg>', "<svg><style>.a{--x:'),u<metadata/>rl(.<metadata/>./x.png),x('}</style></svg>", "<svg a=%22'%22/>", "<svg a='%22'/>", "<svg>'</svg>", '<svg>%27</svg>', '<svg>%22</svg>', "<?x '?><svg/>", "<svg a='b'c='d'/>", '<svg a=b/>', '<svg <a/>', "<svg a='%5c75'/>", "<?xml-stylesheet href='x'?><svg/>"]) assert.notDeepEqual(svg(text), [], text);
  for (const text of ["<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'><path d='M0 0h9'/></svg>", "%3Csvg xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cpath d=%22M0 0%22/%3E%3C/svg%3E%0A", "<?xml version='1.0' encoding='utf-8'?><svg ><g ></g ></svg> ", "<svg><style>.a{fill:%23fff}</style><text>a</text></svg>", "%3csvg%3e%3c/svg%3e%0D%0A%20"]) assert.deepEqual(svg(text), [], text);
});

test('an import before a bracket is refused with a space between too', () => {
  for (const name of ['import', 'src', 'source', 'image-set', 'IMPORT', '-webkit-image-set', '-moz-image-set']) for (const css of [`:${name} ("a.css"){a:b}`, `a:${name}/**/("a.css"){b:c}`]) assert.notDeepEqual(problems(css), [], css);
});

test('only a selector\'s own functions have a bracket in one, for nesting joins a name to its parent\'s', () => {
  const problems = (css) => sheetPaths('a.css', css).problems;
  // Tailwind 4 and postcss-nested write :im{&port("x.css"){}} as :import("x.css"){}, and a build of CSS modules opens that
  for (const css of [':im{&port("a.css"){b:c}}', 'port("a.css"){:im&{b:c}}', ':im{&po{&rt("a.css"){b:c}}}', ':im{&port ("a.css"){b:c}}', ':im{&port{&("a.css"){b:c}}}', ':im{& ("a.css"){b:c}}', ':im{&port(a.css){b:c}}', ':im{@media print{&port("a.css"){b:c}}}', ':is(im)port("a.css"){b:c}', ':is(:im)("a.css"){b:c}', ':im{&\\70 ort("a.css"){b:c}}', 'x(y) .a{b:c}', '.a, x(y){b:c}',
    '@custom-variant x (&port("a.css"));', '@custom-variant x (&("a.css"));', '@custom-variant x (("a.css"));', '@custom-variant x (& ("a.css"));', '@custom-variant x{&port("a.css"){@slot;}}', "a{@apply [&port('a.css')]:flex;}", "a{@apply [&('a.css')]:flex;}", "a{@apply [&port_('a.css')]:flex;}", "a{@apply hover:[&_p,&port(a.css)]:flex;}"]) assert.notDeepEqual(problems(css), [], css);
  for (const css of ['.a{&-b{c:d}&__e{c:d}.dark &{c:d}.f&{c:d}&:not(.g):hover{c:d}&::part(h){c:d}}', '.a:IS(b, c):nth-child(2n + 1 of .d)>:where(e):has(> f)::slotted(g){h:i}', ':host(.a) b:lang("en"), ::highlight(c), ::view-transition-old(d){e:f}', ':global(.a) :local(.b) :deep(.c){d:e}', 'a:-webkit-any(b){c:min(1px)}', ':heading(1) a:-moz-locale-dir(rtl){b:c}', '.a{b:translate(1px);&:hover{c:d}}', '@supports selector(:has(a)){b{c:d}}',
    '@custom-variant dark (&:is(.dark *));', '@custom-variant a (@media (min-width: CALC(1px + 2px)));', '@media (min-width:1px){a{b:c}}', "a{@apply [&_p:nth-child(2)]:flex [&:NOT(.b)>c]:flex [@media(min-width:1px)]:flex;}"]) assert.deepEqual(problems(css), [], css);
  assert.deepEqual(classProblems('a.html', '[&:is(p,h1)]:flex [&_a:not(.b)]:c [@supports(display:grid)]:d a?[f(x)]:[g(y)]'), []);
});

test('what stands for a var() makes no name with what is beside it', () => {
  const problems = (css) => sheetPaths('a.css', css).problems;
  // postcss-custom-properties, which Create React App runs, writes the text of a property where its var() stood
  for (const css of ['.a{b:var(--u)var(--b)}', '.a{b:var(--u,ur)var(--b,l(x.json))}', '.a{b:rgb(205 133 63)var(--b)}', '.a{b:var(--lightningcss-light,ur)var(--lightningcss-dark,l(x))}', '.a{b:VAR(--u)VAR(--b)}', '.a{b:x(var(--u)var(--b))}',
    ':root{--u:url}', ':root{--u:xURLx}', ':root{--u:u\\72l}', ':root{--u:a url}', '@theme{--u:image-set}', ':root{--u:-webkit-image-set}', '@property --u{syntax:"*";inherits:false;INITIAL-VALUE:url}', '.a{b:c/VAR(--e)*d}', '.a{b:ur/var(--e)*c/l(x)}', '.a{b:c/var(--e,var(--f))*d}',
    '@custom-variant x (@media print, &port ("./a.png"));', '@custom-variant x (@media print, ("./a.png"));']) assert.notDeepEqual(problems(css), [], css);
  for (const css of ['.a{b:var(--u) var(--b)}', '.a{b:calc(var(--a)*(1px + var(--b))) rgb(var(--c)/var(--d))}', '.a{b:c var(--image-url);animation:burl 1s}', ':root{--image-url:url("./img/a.png");--x:var(--image-url)}', '.a{b:calc(1px/var(--a) * 2)}', '.a::scroll-button(right){b:c}',
    '@custom-variant x (@media (min-width: 1px), &:is(.b));']) assert.deepEqual(problems(css), [], css);
  for (const c of ['bg-[var(--u,xurl)+(x.json)]', 'bg-[VAR(--u,xURL)+(x.json)]', 'bg-[var(--u)var(--b)]']) assert.notDeepEqual(classProblems('a.html', c), [], c);
  for (const c of ['bg-[var(--u,xurl)+(x.json)]', 'bg-[var(--u)var(--b)]', '[--u:xurl]', '[--u:url]', '[--u:a_-webkit-image-set]', '[--u:u\\72l]']) assert.notDeepEqual(problems(`:root{@apply ${c};}`), [], c);
  assert.deepEqual(classProblems('a.html', "bg-[var(--image-url)] [--image-url:var(--b)] animate-[burl_1s] w-[calc(var(--a)*(1px+2px))] bg-[var(--a,url('./img/a.png'))]"), []);
});

test('beside an image-set() stands no string and nothing that a build writes one for', () => {
  const problems = (css) => sheetPaths('a.css', css).problems;
  // autoprefixer writes url() round each string with a number after it, where a declaration has an image-set
  for (const css of ['a{b:image-set("./a.png" 1x),"o.key" 1x}', 'a{b:"o.key" 1x,image-set}', 'a{b:"o.key" 1x,IMAGE-SET}', "a{b:image-set('./a.png' 1x),'o.key'\n1x}", 'a{b:image-set("./a.png" 1x),x("o.key" 1x);c:d}', 'a{b:-webkit-image-set("./a.png" 1x) "o"}', 'a{b:"o.key"/**/ 1x,/**/image-set}', 'a{b:image-set("./a.png" 1x) \'"\' o.key " 1x"}',
    'a{b:image-set("./a.png" 1x) url("data:image/svg+xml,<g a=\'o.key\' 1x=\'\'/>")}', 'a{b:image-set("./a.png" 1x),var(--a) 1x}', 'a{b:image-set("./a.png" 1x),VAR(--a) 1x}', 'a{b:image-set("./a.png" 1x),theme(--a) 1x}', '@utility z-*{b:image-set("./a.png" 1x),--value([*])}', '@supports (b:image-set("./a.png" 1x),"o.key" 1x){a{b:c}}',
    // a var() brings it to where a string is
    ':root{--i:image-set("./a.png" 1x)}', '@theme{--i:image-set("./a.png" 1x)}', '@property --i{syntax:"*";inherits:false;initial-value:image-set("./a.png" 1x)}', 'a{b:var(--i,image-set("./a.png" 1x))}']) assert.notDeepEqual(problems(css), [], css);
  for (const css of ['a{b:image-set("./a.png" 1x),url("./b.png"),url(\'data:image/png;base64,eA==\') red;c:"o" 1x}', 'a{b:"o" 1x;c:image-set("./a.png" 1x)}', '.image-set[a="b"]{c:var(--image-set) "o" 1fr}', 'a{b:linear-gradient(red,rgb(1 2 3)),image-set(url("./a.png") 1x)}', 'a{b:my-image-set "o" 1x}']) assert.deepEqual(problems(css), [], css);
});

test('a value calls only functions on the list, and has a bracket with no name only in a sum', () => {
  const problems = (css) => sheetPaths('a.css', css).problems;
  // a build drops a word or a / there, and what was on each side of it is one name then
  for (const css of ['a{text-emphasis-position:ur left l(o.key)}', 'a{text-emphasis-position:urleftl(o.key)}', 'a{text-emphasis-position:url left (o.key)}', 'a{text-emphasis-position:urlleft (o.key)}', 'a{b:x(urlright (o.key))}', 'a{grid-column-end:urspan l(o.key)}', 'a{grid-row-end:urlspan (o.key)}', 'a{content:ur/l(o.key)}', 'a{content:ur / l(o.key)}', 'a{content:url/(o.key)}', 'a{b:+l(o.key)}', 'a{b:calc(url (o.key))}',
    ':root{--a:l(o.key)}', ':root{--a:(o.key)}', ':root{--a:(5.key)}', ':root{--a:(1px (o.key))}', ':root{--a:(var(--b))}', '@theme{--a:(o.key)}', '@utility z{content:ur/l(o.key)}', '@media print{a{content:ur/l(o.key)}}', 'a{&:hover{c:d}content:ur/l(o.key);}']) assert.notDeepEqual(problems(css), [], css);
  for (const css of ['a{b:calc((1px + 2px)*-1*(3px - (1px)))}', 'a{b:calc(-1 * (1px))}', ':root{--a:(1.5rem * (2 + 1))}', 'a{b:max(1px,(2px + 1px))}', 'a{b:-webkit-linear-gradient(top,red,blue)}', 'a{b:-webkit-gradient(linear,left top,right top,from(red),color-stop(50%,red),to(blue))}', 'a{b:cross-fade(url("./a.png"),red)}', "a{filter:progid:DXImageTransform.Microsoft.gradient(startColorstr='#1e5799',GradientType=0)}", 'a{filter:alpha(opacity=50)}', '@font-face{src:local("A"),url("./a.woff2") format("woff2") tech(variations)}', 'a{b:--mine(1px)}', 'a{width:-moz-calc(1px + 2px)}', 'a{width:if(style(--a: b): 1px)}', 'a:has(+ b):-webkit-any(c){b:var(--c)}', '@supports (display:grid) and (not (display:inline-grid)){a{b:c}}', 'a{b:translateX(1px)rotate(1DEG)}']) assert.deepEqual(problems(css), [], css);
});

test('a var() has no string but in what it falls back to, and a class no image-set', () => {
  const problems = (css) => sheetPaths('a.css', css).problems;
  // webpack opens the file of var(--x from "file") in a CSS module, and a build may drop a word between the two
  for (const css of ['a{b:var(--x from left"o.key")}', 'a{b:var(--x fr left om "o.key")}', "a{b:VAR(--x fromspan 'o.key')}", 'a{b:var( "o.key")}', 'a{b:var(--x (1px) "o.key")}', 'a{b:c(var(--x/**/ "o.key"))}']) assert.notDeepEqual(problems(css), [], css);
  for (const css of ['a{b:var(--x,"o") "c"}', 'a{b:var(--x, c "o")}', 'a{b:var(--x) "o"}', 'a{b:var(--x, var(--y, "o"))}', `a{b:${'var(--x) '.repeat(500)}}`]) assert.deepEqual(problems(css), [], css);
  for (const word of ["[b:var(--x_from_left'o.key')]", '[b:VAR(--x_fr_left_om_"o.key")]', "[b:'o.key'_1x,image-set]", "bg-['o.key'_1x,image-set]", '[b:"o.key"_1x,IMAGE-SET]']) {
    assert.notDeepEqual(classProblems('a.html', word), [], word);
    assert.notDeepEqual(sourceProblems('a.js', word), [], word);
    assert.notDeepEqual(classProblems('a.png', word, { bytes: true }), [], word);
    assert.notDeepEqual(problems(`a{@apply ${word};}`), [], word);
  }
  for (const word of ["[b:var(--x,'o')]", "content-[var(--x)_'o']", 'an-image-set', '.image-set[a]']) assert.deepEqual(classProblems('a.html', word), [], word);
});

test('an address and an SVG as text hold nothing that an optimiser undoes into another name', () => {
  const problems = (css) => sheetPaths('a.css', css).problems;
  // cssnano 5 to 7 undoes the escapes of a path and the wide letters of a host, and writes the address with no quotes
  const refused = ['a.example/%29,url%28.%09./up.key%29,url%28#', 'a.example/%22', 'a.example/%27', 'a.example/%5C', 'a.example/%2521', 'a.example/%', 'a.example/%2', 'a.example/%zz', 'a.example/%00', 'a.example/%0a', 'a.example/%7f', 'a.example/%61', 'a.example/%2A', 'a.example/\x01.\x02./x', 'a.example/\x7f',
    'a.example\uff09\uff0curl\uff08x.png\uff09\uff0curl\uff08/#', 'a.example%29,url%28x.png/#', 'a.example,x/', 'a:b@a.example/', '\u00e9.example/', 'a.example:x/', 'a.example;/', '%61.example/'];
  for (const address of refused) for (const start of ['https://', '//']) {
    assert.notDeepEqual(problems(`a { b: url(${start}${address}); }`), [], address);
    assert.notDeepEqual(classProblems('a.html', `<b class="bg-[url(${start}${address})]">`), [], address);
  }
  for (const address of ['a.example', 'a.example/', 'a-b.example:8080/x_y/@1.2/a.png?v=1&b=2#c', 'a.example?family=A+B:wght@400;700%7CC&text=a%2Cb%3A%5B%5D%26%40', 'a.example#a', 'a.example/a%20b/%C3%A9/\u00e9.png']) for (const start of ['https://', '//']) assert.deepEqual(problems(`a { b: url("${start}${address}"); }`), [], address);

  // it takes a tab out of a data: in base64, wherever that stands, and an empty line out of an attribute
  const svg = (text) => problems(`a { b: url("data:image/svg+xml${text}"); }`);
  for (const text of [";base64,eA#<g class='im\tage-set(.\t./x.png)'/>", ',eA<g/>', ',%20x<g/>', ';base64,<g/>', ';charset=utf-8;base64,<g/>', ";BASE64,<g/>", ",<g id='data:image/svg+xml;base64,'/>", ",<g id='DATA:IMAGE/SVG+XML,'/>", ",<g a='.%0a%0a./x'/>", ",<g a='.\t./x'/>", ",<g a='.%7f./x'/>", ",<g a='im%0d%0aage-set'/><g a='image-%0a%0aset(#a)'/>", ",<g a='u%0a%0arl(x)'/>", ",<g a='source%0a%0aMappingURL'/>", ",<g a='%7Ep'/>", ",<g a='&#65;'/>"]) assert.notDeepEqual(svg(text), [], text);
  for (const text of [';utf8,<g/>', ',%20<g/>', ';charset=UTF-8,%3Cg/%3E', ", %0a<g\td='M0 0%0a%0aL1 1'%0a/>"]) assert.deepEqual(svg(text), [], text);
});

test('a copied SVG names nothing that a build follows', () => {
  const dir = mkdtempSync(join(tmpdir(), 'keel-svg-'));
  try {
    mkdirSync(join(dir, 'assets/img'), { recursive: true });
    writeFileSync(join(dir, 'assets/base.css'), 'a { b: url(./img/a.svg); }');
    const svg = (inside) => { writeFileSync(join(dir, 'assets/img/a.svg'), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${inside}</svg>`); return handOverProblems(dir, []).filter((p) => p.startsWith('assets/img/a.svg')); };
    // each name on a list counts
    for (const name of ['SCRIPT', 'foreignObject', 'iframe', 'object', 'embed', 'link', 'meta', 'img', 'picture', 'source', 'video', 'audio', 'track', 'base', 'input']) { assert.notDeepEqual(svg(`<${name}/>`), [], name); assert.deepEqual(svg(`<x${name}/><${name}x/>`), [], name); }
    for (const name of ['HREF', 'src', 'srcset', 'imagesrcset', 'data', 'poster', 'action', 'formaction', 'background']) { assert.notDeepEqual(svg(`<g ${name}="o.png"/>`), [], name); assert.deepEqual(svg(`<g x${name}="o.png" ${name}x="o.png"/>`), [], name); }
    for (const kind of ['png', 'jpg', 'jpeg', 'gif', 'webp']) assert.deepEqual(svg(`<image href="data:image/${kind};base64,eA=="/>`), [], kind);
    // and nothing that runs where someone opens the picture itself
    for (const inside of ['<g onload="a()"/>', '<g ONCLICK="a()"/>', '<g x:onload="a()"/>', '<set attributeName="href" to="#a"/>', '<animate attributeName=" xlink:HREF " values="#a"/>', '<set attributeName="on&#108;oad" to="a"/>', '<a href="javascript:a()"/>']) assert.notDeepEqual(svg(inside), [], inside);
    for (const inside of ['<animate attributeName="opacity" values="0;1"/>', '<g font-size="1" version="1"/>']) assert.deepEqual(svg(inside), [], inside);
    for (const inside of ['<g STYLE="a:url&#40;o.png)"/>', '<text>image&#45;set(o.png)</text>', '<text>url&#40;o.png)</text>', '<g fill="url(\u00a0#a)"/>', '<g fill="url&#40;\u00a0#a)"/>', '<g fill="URL&#40;o.png)"/>', '<g fill="Image-set&#x28;o.png)"/>', '<g fill="url&#40;o.png)"/>', '<style><![CDATA[@import "o.css";]]></style>', '<g fill="IMAGE-SET(o.png)"/>', '<style TYPE="text/less"/>', '<style LANG="less"/>', '<g a="&#;"/>', '<g>&LPAR;</g>', '<g xmlns="http://www.w3.org/1999/XHTML"/>', '<?XML-stylesheet href="#a"?>']) assert.notDeepEqual(svg(inside), [], inside);
    for (const inside of ['<a href=" #a "/>', '<!DOCTYPE svg PUBLIC "a" "b">', '<!doctype svg>', '<stylex>@import "a"</stylex><xstyle>@import "a"</xstyle>', '<g xstyle="}" stylex="}"/>', '<style langx="less" xlang="less" typex="less" xtype="less"/>', '<g a="&apos;"/>', '<?a b="c" ?>', '<text>]]&gt;</text>']) assert.deepEqual(svg(inside), [], inside);
    // where two parsers may see another end, there is none: xml5ever ends a comment at --!> too, and a page reads one in a <style>
    for (const inside of [`<image y:='a="' href='../o.png' z:='"'/>`, `<g a='b="' href='../o.png' c='"'/>`, '<!-- --!><image href="../o.png"/><!-- -->', '<!--><image href="../o.png"/><!-- -->', '<!---><image href="../o.png"/>-->', '<!-- a -- b -->', '<?><![CDATA[ ?><image href="../o.png"/><!-- ]]><!-- -->', '<?a <b?>', '<?a >?>', '<? a?>', '<![CDATA[<image href="../o.png"/>]]>', '<style><![CDATA[a>b{c:d}]]></style>', '<!DOCTYPE svg "<a">', '<style><!-- @import "o.css"; --></style>', '<g\u00a0a="b"/>', '<g a="b"\fc="d"/>', '<g a:b:c="d"/>', '<g :a="b"/>', '<g a="b"/ >',
      // Vite writes the text of one into the sheet, and looks for these there
      '<desc>image-set(../o.png)</desc>', '<desc>url(../o.png)</desc>', '<!-- -webkit-IMAGE-SET(o.png) -->', '<g a="image-set(o.png)"/>']) assert.notDeepEqual(svg(inside), [], inside);
    for (const inside of [`<g ${'a'.repeat(4e5)}:=""/>`, `<a href="#${' '.repeat(4e5)}!"/>`, `<a href="data:image/png;base64,${' '.repeat(4e5)}!"/>`, `<g a="${'\\'.repeat(4e5)}"/>`, `<g ${' '.repeat(4e5)}`, `<g a="b"${' a'.repeat(2e5)}`]) { const before = performance.now(); svg(inside); assert.ok(performance.now() - before < 3000, inside.slice(0, 40)); }
    for (const inside of ['<path fill="url&lpar;../o.png)"/>', '<path style="fill:url&lpar;../o.png)"/>', '<style>.a{fill:ur<!-- -->l(../o.png)}</style>', '<style>.a{fill:ur<g/>l(#a)}</style>', '<style>.a{fill:ur<!-- -->l("../o.png")}</style>', '<style>&commat;import "../o.css";</style>', '<style>&#64;import "../o.css";</style>', '<img xmlns="http://www.w3.org/1999/xhtml"/>', '<h:b xmlns:h="http://www.w3.org/1999/&#120;html"/>', '<meta content="o.png"/>', '<a srcset="https://a.example/b 1x, ../o.png 2x"/>', '<a srcset="#a, ../o.png"/>', '<style type="less">.a{b:c}</style>', '<style type="text&sol;less">.a{b:c}</style>', '<style type="text/css">.a{b:url(o.png)}</style>', '<style><![CDATA[.a{b:url(o.png)}]]></style>', '<path style="b:u/**/rl(o.png)"/>', '<path fill="src(o.png)"/>', '<path fill="u\\72l(o.png)"/>', '<style>.a{b:url(#a)}', '<g <a/>', '<g a="<"/>', '<style type=text/css>.a{b:c}</style>', '<!-- a', '<style/><style>@plugin "x";</style>', '<style>.a{b:url("./o.png")}</style>', '<a:style>@import "o.css";</a:style>', '<STYLE>@import "o.css";</STYLE>', '<style><!-- </style> -->@import "o.css";</style>'
      , '<image href="../o.png"/>', "<image xlink:href='o.png'/>", '<a href=../o.txt>x</a>', '<image href=" &#46;&#x2e;/o.png"/>', '<image HREF = "/o.png"/>', '<script>x</script>', '<svg:script/>', '<foreignObject/>', '<?xml-stylesheet href="#a"?>', '<!DOCTYPE svg [<!ENTITY a "b">]>', '<style>@import "#a";</style>', '<style type="text/less">.a{b:c}</style>', '<style lang="less">.a{b:c}</style>', '<style a="<>" type="text/less">.a{b:c}</style>', '<style type=text/x-scss>.a{b:c}</style>', '<style>.a{fill:url(o.svg)}</style>', '<path fill="url( \'../o.svg#a\')"/>', '<path style="fill:u\\72l(#a)"/>', '<style>.a{b:image-set("o.png" 1x)}</style>', '<image href="data:image/svg+xml,a"/>', '<image srcset="o.png"/>', '<g data="o.png"/>', '<g poster="o.png"/>', '<g src="o.png"/>', '<style>.a{b:src("o.png")}</style>', '<STYLE>.a{b:u\\\\rl(o.png)}</STYLE>', ...['plugin', 'config', 'reference', 'source', 'use', 'forward'].map((at) => `<style>@${at} "o";</style>`)]) assert.notDeepEqual(svg(inside), [], inside);
    for (const inside of ['<use xlink:href="#a"/>', '<a href="https://x.example/a">x</a>', '<image href="data:image/png;base64,eA=="/>', '<style type="text/css">.a{fill:url(#a)}</style>', '<style>@media print{.a{b:c}}</style><path fill="url(\'#a\')" style="fill:red"/>', '<!-- a: b --><text>a \\ b</text>', '<image href=""/>', '<style/><path d="M0 0"/>', '<style type="text/css"><![CDATA[ .a{fill:#fff} ]]></style>', '<g a=\'"\' b=">" c:d="e"\n/>', '<text>&#169; &amp; &quot;(a), "b"&quot; ../c</text>', '<?xpacket begin="x"?><g transform="rotate(1),scale(2)"/>', '<feColorMatrix type="matrix"/><text xml:lang="en" lang="en-GB">a</text><a:grid type="xygrid"/><b a:type="arc"/>']) assert.deepEqual(svg(inside), [], inside);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a class names no file as css-modules and webpack read one', () => {
  // postcss-modules-values takes any at-rule with value in its name, and webpack a var(--x from "file")
  for (const c of ["[@xvalue_a_from_'o.css']:flex", "[@MyValues_a_from_'../o.css']:flex", '[@x_a]:flex', '[@x_@media]:flex', "[color:var(--x_from_'o.css')]", '[color:var(--x_from_"@me/o.css")]', "[color:var(--x_from/**/'o.css')]", '[compose-with:b]', "[color:src('o.png')]"]) {
    assert.notDeepEqual(classProblems('a.html', c), [], c);
    assert.notDeepEqual(sourceProblems('a.ts', c), [], c);
    assert.notDeepEqual(problems(`.a { @apply ${c.replace(/\/\*\*\//, '')}; }`), [], c);
  }
  for (const c of ['[@xvalue_a]:flex', "[@xvalue_a_from_'../o.css']:flex", "[@xvalue_a_from_'o.css']:flex", "[color:a_'../o.css']", "[color:var(--x_from_'o.css')]", '[compose-with:b]']) assert.notDeepEqual(classProblems('a.png', c, { bytes: true }), [], c);
  // a quote in a comment hides the end of a variant, and Tailwind 3 takes the class all the same
  for (const c of ["[@xvalue_a/*'*/_from_'../o.css']:flex", "[@layer_y;c:src('../o.png');b/*'*/]:[@media_print]:flex", "[@layer_y;b]:[@layer_z;color:var(--x_from_'../o.css');d/*'*/]:flex", "[@x_a/*'*/]:flex"]) assert.notDeepEqual(sourceProblems('a.ts', c), [], c);
  for (const name of ['compose-with', 'COMPOSES']) assert.notDeepEqual(problems(`a { ${name}: b; }`), []);
  assert.notDeepEqual(problems('a { content: "@xvalue a"; }'), []);
  for (const c of ['[@media(hover:hover)]:flex', '[@supports_(display:grid)]:grid', '[@container_x_(width>1px)]:flex', '[@layer_a]:flex', '[@MEDIA_print]:[&_p:is(a)]:flex', 'x[@name]', '[a-src(b)](c)', '[@starting-style]:hidden', '[@scope_(.a)]:flex']) for (const read of [classProblems, sourceProblems]) assert.deepEqual(read('a.ts', c), [], c);
  for (const c of ['{"required":["valid_from","valid_to"]}', '{"a":["valid_from"],"path":"/x"}', '["valid_from",{"b":1}]', '[@name]: https://x.example', '[Compose]', '2024 [composed]', '[@name]:', '[it\'s', "['a',"]) assert.deepEqual(sourceProblems('a.json', c), [], c);
});

test('a text written into an app\'s source has no url() after a [ in one word, for Tailwind 3 takes more for a class', () => {
  // each of these gave a url() of its path in the output of Tailwind 3.4.17
  for (const c of ['[x1:url(../o.png)]', '[_a:URL(../o.png)]', '[aB:\\75rl(../o.png)]', '[a_b:\\75_rl(../o.png)]', "[x1:image-set('../o.png'_1x)]", '[x1:rgb(205_133_63)rl(../o.png)]', '[x1:rgb(205_133_63)rl^(../o.png)]', 'text-sm/[--alpha]url(../o.png))]', '[x1:url(o/o.png)]',
    // Tailwind 3 writes the fallback of a theme() it does not know, and a second build reads what is left without its comments
    '[x1:theme(zz,ur)l(../o.png)]', "[x1:theme(zz,i)mage-set('../o.png'_1x)]", '[x1:ur/**/l(../o.png)]', "[x1:image/*a*/-/**/set('../o.png'_1x)]", '[x1:#cd853f/**/rl(../o.png)]',
    // where a value holds screen( or theme(, Tailwind 3 looks each name up, constructor too, and that gives back what is after it
    '[x1:screen(sm)constructor()l(../o.png)_ur]', '[x1:(screen(sm)constructor()l(/etc/o.png))_ur]', '[x1:b/*#_sourceMappingURL=../o.txt_*/]',
    // it takes a ` for a quote, so what is after one can end the rule and start another; so can the ; of a variant
    "[x1:`}@import_'../o.css';b{c:d]", "[x1:`}@\\69mport_'../o.css';b{c:d]", "[x1:`;composes:b_from_'../o.css';y:`]", "[x1:`}:import('../o.css'){a:b]", "[x1:`}@value_a_from_'../o.css';b{c:d]", "[@layer_a;@import_'../o.css'/*'x*/;b]:flex", '[x1:`}_@other_x;b{c:d]',
    // what an own url() holds is read too, before it is let through
    "[x1:/*_url('data:a/b,*/;}@import')/../../o.css';b{c:d]", "[x1:/*_url('data:a/b,*/ur')l(../o.png)]", "[x1:/*_url(https://x.example/*/ur)/**/l(../o.png)]", '[x1:ur<alpha-value>(o.key)]/[l]', 'bg-[ur<alpha-value>(o.key)]/[l]',
    // a comment may start in a string, or in another class
    "[x1:'/*'_ur/**/l(../o.png)]", '[b1:*/l(../o.png)]', '[b1:*/(../o.png)]', "[b1:*/-set('../o.png'_1x)]", "[b1:*/))t('../o.png'_1x)]'"])
    assert.match(sourceProblems('a.ts', `x\n<b>${c}</b>\ny`).join(), /^a\.ts:2: (has a url\(\) or an image-set\(\) after a \[ in one word|the class )/, c);
  assert.match(sourceProblems('a.ts', 'bg-[url(../o.png)]').join('\n'), /^a\.ts:1: the class bg-\[.*$/);
  // whatever stands between the two parts of a name
  assert.equal(sourceProblems('a.ts', '[x1:rgb(205_133_63)"rl(../o.png)]').length, 1);
  // Tailwind 3 takes what is after the ] with it here, where no class is read
  for (const rest of [...['@IMPORT', '@import', '@value', '@plugin', '@config', '@reference', '@source'].map((name) => `${name}_'../o.css'`), 'composes:b', ':import(x)', 'sourceMappingURL=x', '<alpha-value>', '@xvalue_a', 'compose-with:b', "_from_'o.css'", '_from/**/', '_from"],/../o.css"', "/**/FROM_'o.css'", 'src(o.png)', '*/rc(o.png)', ';@x', '}@x', '{_@x',
    ...['*/', '*/))'].flatMap((mark) => ['', 'mage-set', 'age-set', 'ge-set', 'e-set', '-set', 'set', 'et', 't', 'rl', 'L'].map((end) => `${mark}${end}(../o.png)`)), 'url(../o.png)', "Image-set('../o.png')", 'theme(a)', 'screen(sm)', 'f(1)rl(../o.png)', 'url(./a*b.png)'])
    assert.match(sourceProblems('a.ts', `text-sm/[a]${rest}`).join(), /^a\.ts:1: has a url\(\)/, rest);
  assert.equal(sourceProblems('a.ts', 'text-sm/[a]url(../o.png) '.repeat(100)).length, sourceProblems('a.ts', '[a:url(../o.png)] '.repeat(100)).length);
  for (const c of ['^[A-Z]{3}$', '^[^@;]+@[^@]+\\.[a-z]{2,}$', '["a@b.example",{"c":1}]', 'url(x)[0](y)', '[x1:url(./o.png)]', 'bg-[url(./a.png)]', "mask-[url('./a.svg')]", 'fill-[url(#g)]', 'bg-[url(https://x.example/a.jpg)]', '[theme](https://x.example)', '["src/**/*.ts"].map(f)', '[a/*b*/](c)', '[x1:url(#g)]', "[x1:url('data:image/png;base64,eA==')]", 'url(../o.png)', '[a](b) url(x)', '[url]', '[world](c)', 'f(url)[1]', '[a](b)[c]-early', '["a","b"].map(f)']) assert.deepEqual(sourceProblems('a.ts', c), [], c);
  assert.equal(sourceProblems('a.ts', '[x1:url(../o.png)]\n'.repeat(100)).length, 20);
  for (const c of ['[x1:url(', '[', 'x', '[)', ')rl(', '[a)rl', 'url(', '[\\7', '[a]:', '[\']:', '[a][', '[a_from"', '[url("', '[x1:url(../o.png)]\n', '[/*(']) moment(c, () => sourceProblems('a.ts', c.repeat(100000)));
  for (const c of ['.a~b ', '[a="~b"]', 'a!b/c ']) moment(`custom-variant ${c}`, () => problems(`@custom-variant x (&:is(${c.repeat(500000 / c.length)}));`));
  moment('comments', () => assert.deepEqual(sourceProblems('a.ts', `x1:[${'x/*('.repeat(100000)}`), []));
});

test('handOverProblems reads each sheet an app is given and all text a build would, and says what is missing', () => {
  const m = mkdtempSync(join(tmpdir(), 'hand-over-'));
  try {
    for (const d of ['assets/vendor', 'pages/x', 'node_modules/y', '.git/y', '.mockup-engine/x', '.mockup-engine/_cacache/x', 'pages/Node_Modules', 'pages/x.png', 'pages/y.css', 'other']) mkdirSync(join(m, d), { recursive: true });
    mkdirSync(join(m, 'assets/img/gone.png'), { recursive: true }); // a folder, so no picture is there
    const bad = '<b class="bg-[url(../../n.txt)]">';
    writeFileSync(join(m, 'assets/tokens.css'), 'a { b: url(img/gone.png); }');
    writeFileSync(join(m, 'assets/base.css'), '@import "../x.css";');
    for (const f of ['assets/vendor/lib.css', 'pages/x/a.html', 'pages/x/a.png', 'pages/x/a.svg', 'pages/x/a.scss', 'pages/x/a.any', 'pages/x/none', 'node_modules/y/a.html', 'node_modules/a.html', '.git/a.html', '.git/y/a.html', '.mockup-engine/a.txt', '.mockup-engine/x/a.html', '.mockup-engine/x/a.log', '.mockup-engine/_cacache/x/a', 'a.lock', 'pages/Node_Modules/a.html', 'a.PNG', 'pages/x.png/a.html', 'pages/y.css/a.html', 'pages/.css', 'pages/a.css', 'pages/b.CSS', 'other/node_modules', 'other/.git']) writeFileSync(join(m, f), bad);
    // a file that is not text looks like a class now and then, whatever it is called
    writeFileSync(join(m, 'pages/x/text'), '[a:f(x)]');
    writeFileSync(join(m, 'pages/x/fine.html'), '<b class="bg-[url(./é.png)]">');
    writeFileSync(join(m, 'pages/x/bytes'), Buffer.from('\xff [a:f(x)]', 'latin1'));
    writeFileSync(join(m, 'pages/x/more.html'), Buffer.from('\xff\xa0 bg-[url(../x.png)]', 'latin1'));
    symlinkSync('..', join(m, 'pages/up')); // no end, if each were followed again
    symlinkSync('../node_modules', join(m, 'pages/z')); // a build does not go down node_modules, but follows a link into it
    // the checks write in .mockup-engine/ while this reads, and the engine that runs may be there
    symlinkSync('nowhere', join(m, '.mockup-engine/gone'));
    symlinkSync(fileURLToPath(new URL('../..', import.meta.url)), join(m, '.mockup-engine/toolchain'));
    writeFileSync(join(m, '.mockup-engine/.gitignore'), '*\n'); // Tailwind passes over it for a pattern that names an extension
    assert.deepEqual(handOverProblems(m).map((p) => p.split(' ')[0]), ['tokens.css:', 'base.css:1:', '.git/a.html:1:', '.mockup-engine/_cacache/x/a:1:', '.mockup-engine/a.txt:1:', '.mockup-engine/x/a.html:1:', '.mockup-engine/x/a.log:1:', 'a.PNG:1:', 'a.lock:1:', 'node_modules/a.html:1:', 'other/.git:1:', 'other/node_modules:1:', 'pages/.css:1:', 'pages/Node_Modules/a.html:1:', 'pages/b.CSS:1:', 'pages/x/a.any:1:', 'pages/x/a.html:1:', 'pages/x/a.png:1:', 'pages/x/a.scss:1:', 'pages/x/a.svg:1:', 'pages/x/more.html:1:', 'pages/x/none:1:', 'pages/x/text:1:', 'pages/x.png/a.html:1:', 'pages/y.css/a.html:1:', 'pages/z/y/a.html:1:']);
    assert.match(handOverProblems(m)[0], /^tokens\.css: url\(img\/gone\.png\) is not there$/);
    // by the name of the folder it is in, and of the one a link to it leads to
    symlinkSync(m, `${m}-link`);
    writeFileSync(join(m, 'assets/base.css'), '@import "/x.css";');
    assert.match(handOverProblems(m)[1], /does not name a stylesheet beside it/);
    for (const name of [m, `${m}-link`]) { writeFileSync(join(m, 'assets/base.css'), `@import "${basename(name)}/x.css";`); assert.match(handOverProblems(`${m}-link`)[1], /a folder the mockup is in/); }
    rmSync(`${m}-link`);
    symlinkSync('nowhere', join(m, 'gone'));
    assert.throws(() => handOverProblems(m), /ENOENT/);
    rmSync(join(m, 'gone'));
    symlinkSync('loop', join(m, '.mockup-engine/loop'));
    assert.throws(() => handOverProblems(m), /ELOOP/);
  } finally { rmSync(m, { recursive: true, force: true }); }
});
