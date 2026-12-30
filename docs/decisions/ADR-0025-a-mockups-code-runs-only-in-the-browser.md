# ADR-0025: A mockup's code runs only in the browser

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-28 |
| Deciders | the agent that made the fix, under Bernard Tebandeke's rule that fixes come before the ship |
| Requirements | none: the review of the toolchain fix, 2026-12-28 |
| Supersedes | none |
| Amended by | none |

## Context

`inventory.mjs`, `import-mockup.mjs` and the sign-off's contract check need values that a mockup
keeps in JavaScript: `data/fixtures.js`, `strings/*.js`, the icon table in `components/Icon.js` and
the menu in `components/AppLayout.js`. They evaluated those files with `node:vm`, which node
documents as no security mechanism. An object from outside a context, or an error thrown into it,
leads back to node's own `Function`, and from there to the machine. Two things the skills hand an
app did the same: the sample backend's seed, and the React reference's test of its formats against
the mockup's runtime. A mockup is often someone else's.

## Decision

**Nothing evaluates a mockup's code in node: no engine script, and no code a skill hands an app.**
`lib/mockup-code.mjs` opens an empty page in the pinned browser, with no network, evaluates the
source there and prints the result as JSON. It is a process of its own, started and waited for by
`readMockupCode` in `lib/fixtures.mjs`. It ends by itself, its browser with it: when a file is still
running after 30 seconds, which is an error that names the file, and when the command that started it
is gone. An app gets answers, as JSON it keeps: `seed/fixtures.json`
for the backend, `tests/mockup-oracle.json` for the format test. The command that writes each reads
its text for classes first, for an app's Tailwind may scan it (below).

**A stylesheet handed to an app names only what goes with it, for a build opens the files it names
and Tailwind runs its plugins.** `lib/sheets.mjs` holds the rule. In a sheet that `import-mockup` or
`split-css` hands the app:

- a `url()` or an `image-set()` names a font or an image in `assets/`, by its extension, and those
  are copied beside the sheet. One that starts with `//`, `http://`, `https://` or `data:`, in lower
  case and with no `..`, or that is empty or a `#fragment`, names no file. Vite opened
  `HTTPS://x/../../../o.png` as a path.
- an `@import` or an `@reference` names one of the four sheets that are copied, where the mockup has
  it, a package, one `.css` file at a package's top, or a remote sheet by `http://` or `https://`.
  Where Vite finds no such file beside the sheet it opens one by that path from the folder it runs
  in, so `./mockups/m/assets/evil.css` brought in a sheet that no check had read, and with it a file
  from outside the app, or through Less a script. Tailwind opens `//etc/x.css` from the root of the
  disk.
- a package is one that the app's `package.json` has. Vite, and a build with a `baseUrl`, look for
  any other among the app's own files: `service-account.json` was published, and `@plugin "seed"`
  ran the app's `seed.js`. `tailwindcss` itself is let through, for without it no such sheet builds.
  The import asks this, for `check-config` and the sign-off do not know the app. The cure is in the
  app, so it needs no new round. A block that `split-css` cuts names neither a sheet nor a package,
  for no sheet is beside a module.
- `@plugin` and `@config` name a package in quotes, with no path after it. npm links the packages of
  a workspace into `node_modules`, the app among them, so `app/mockups/m/assets/evil.mjs` is a
  script of the mockup's, and a build ran it.
- `tailwindcss` is imported with `source(none)`, or with a `source()` in `../components` or
  `../pages`, and `@source` names those two or a folder in one. Tailwind makes CSS of any text it
  scans, so `bg-[url(../../../notes.txt)]` in a page of the mockup or in its strings had the build
  publish that file. The last part of what is scanned is a folder, `**/*`, or files by an extension
  that is no picture's: Tailwind passes over a picture in a folder, but not one that `img/*` names
  or whose extension is in capitals, and it took a class from the bytes of one.
- `@value`, `composes`, `compose-with`, `:import` and `from "..."` are refused: they do nothing in a
  mockup in a browser, and a build of CSS modules follows them, also `:import (` with a space, which
  webpack's own CSS takes and cssnano writes without one. It takes any at-rule with `value` in its
  name for a `@value`, so a class may be under `@media`, `@supports`, `@container`, `@layer`,
  `@starting-style` or `@scope` alone: `[@xvalue_a_from_'mockups/m/assets/x.css']:flex` in an
  `@apply` ran a script of the mockup's on Tailwind 4. webpack follows `var(--x from "file")` as
  well, so a `var()` has one name before its comma or its end, in a class too.
- A comment that holds `webpackX:`, for any name after `webpack`, is refused: webpack's own CSS runs
  what follows as JavaScript when a `url()` comes after it.
- In what the import writes of fixtures and strings a `//# sourceMappingURL` is refused for every
  app: Vite's dev server opened the file it names, also from inside a string that ends in U+2028,
  and source-map-loader takes a space before the `=`.
- Nor has it `__next_internal`: Next.js finds its own comment in the text of a module, a string
  included, and writes the names in it as code. A fixture with `/*
  __next_internal_client_entry_do_not_use__ ... auto */` ran a script in `next build` on webpack, in
  14, 15 and 16.
- A string in a `theme()` is a plain path, `colors.red.500`, with at most a `/ 50%` or a `/
  var(--x)` after it. Tailwind 4 takes its quotes off, undoes its escapes a second time and writes
  what is after the `/` as CSS, so one closed the function and named a file outside the app, which
  Vite and Next.js published.
- A `data:` is a picture or a font in base64, or an SVG as text. Its type is `image/`, `font/`,
  `application/font-*`, `application/x-font-*`, `application/vnd.ms-fontobject` or
  `application/octet-stream`. webpack reads the types it knows, and with a page as its entry it
  opened and published the files that a `data:application/manifest+json` named, in base64 that hid
  them. An SVG as text ends in a `>`, holds no `&` but in `&amp;`, `&lt;` and `&gt;`, and has no
  quote but round an attribute that holds none: cssnano 5 to 7 undoes the rest, takes elements out,
  joins what is left and writes it in quotes of its own, so `&#39;),url&#40;`, and
  `'),u<metadata/>rl(` in a `<style>`, became a `url()`, and Next.js, webpack and Vite published the
  file. Vite 8 looks for an `image-set(` inside the string as well. So one as text is read as a
  copied SVG is, and its text outside the tags has no bracket, slash, quote or `@`, and no comment.
  It starts with a tag, has no `;base64` and no second `data:`, and is read with its tabs and line
  ends taken out as well: cssnano takes those out, and joined `im`, a tab and `age-set(`. An SVG
  that needs more goes in base64 or in a file. Rspack asks a rule's `test` of the whole address, so
  one in base64 that ended in `.less` ran a script.
- A `var()` has a space, a `,`, a `/` or an operator between it and what is beside it, and never
  stands right after another function: `var(--a) var(--b)`, not `var(--a)var(--b)`. No custom
  property and no fallback holds a word with `url` or `image-set` in it, but a plain `url()`.
  `postcss-custom-properties`, which Create React App runs, writes the text of a property of `:root`
  where its `var()` stood: `ur` and `l(../../x.json)` in two of them became a `url()`, and a build
  with nothing added to it published a file from outside the app, and ran a picture of the mockup's
  as a script. A minified sheet that has `var(--a)var(--b)`, as Lightning CSS writes, is refused,
  honest or not: 2 of 2,625 published and built sheets had one.
- A value calls only functions on a list, a custom function (`--x()`) among them, and has a bracket
  with no function before it only round plain numbers or inside a function, as in `calc((1px + 2px) *
  2)`. An optimiser or a prefixer drops a word, a slash or a space from some properties, and what
  stood on each side of it is one name then. Real builds with `autoprefixer` or
  `postcss-preset-env` published a file of the app's that way.
- An `image-set()` stands in a declaration with no string beside it, nor a `var()`, a `theme()` or a
  `--x()` that may give one, and in no custom property. `autoprefixer` writes a `url()` round each
  string with a number after it in such a declaration. webpack, Vite 8 and Next.js on webpack
  published a file of the app's that way, and webpack with a page as its entry one from outside it.
- In a selector only a selector's own functions have a bracket, `:is(`, `:nth-child(` and the others
  on a list, in an `@custom-variant` and in a class of an `@apply` too. Nesting writes the parent's
  selector where a `&` stands, so `:im{&port("x.css")}` became `:import("x.css")`, which a build of
  CSS modules opens. Tailwind 4 does it by itself, in an `@apply [&port('x.css')]:flex` too, and
  postcss-nested and Tailwind 3's nesting do it. A pseudo-class that is not on the list yet is
  refused, honest or not.
- A web address has a plain host, of letters, digits, `.`, `_` and `-` and a port, and no control
  character. After the host an escape gives a space, a letter not in ASCII, or one of `# & + , / : ;
  = ? @ [ ] { | }`. cssnano 5 to 7 undoes the escapes of a path, and turns the wide brackets of a
  host into plain ones, and writes the address with no quotes:
  `https://a.example/%29,url%28x.json%29` became a second `url()`. Next.js and webpack published a
  file from outside the app, and ran a picture of the mockup's as a script. An address with a `%28`,
  a `%25` or a `%61` in it is refused, honest or not.
- An SVG that is copied is read tag by tag, and what is not plain is refused: attributes in quotes,
  no entity but a number or XML's own five, no script, no element or namespace of a page, no
  `<!ENTITY`. It has no `on...` attribute and no animation of one or of an `href`, which run where
  someone opens the picture itself. A comment holds no `--`, a CDATA section and a `<?...?>` hold no
  `<` or `>`, and a `<style>` holds no comment of XML, for Parcel's parser ends these elsewhere than
  others do: `--!>` hid an `<image>`. A `<style>` and a `style=""` hold what a sheet may, with no
  file. A link goes to an `#id`, a picture in base64 or an `http://` or `https://` address. Parcel
  reads an SVG like a page: it published the file from outside that an `<image>` named, and ran a
  script through Less, and a list of what to refuse was passed in five ways. Vite 6 to 8 write a
  small SVG into the sheet as text and look there for an `image-set(`, so an SVG holds none, nor a
  `url(` but of an `#id`, wherever it stands, and an `image-set()` names no SVG: a `<desc>`
  published a file with no plugin at all.
- `sourceMappingURL` stands in a sheet only in a comment that names a `.map` beside it. The dev
  server of Vite, 5 to 8, and the build of Create React App look for it in the text, so one in a
  string or an address opened a file, and in base64 no `..` showed. No other name is let through,
  for a picture is copied beside the sheet.
- A query on a file's name is a version alone, `?v=4.7.0`, `?t=1623`, `?x1y2z3` with a digit in it,
  or `?#iefix`. Vite 5's dev server took `a.cur?x.less` for a sheet and ran a script through Less,
  and vue-loader took `b.svg?vue&lang=js` for one.

**The sheet is read strictly, and what is not on the list is refused with its line.** Searching for
paths was tried twice, and got past each time with a real build: Vite resolves `a.png?/../../x`
before it drops the query, webpack runs what stands before a `!`, PostCSS ends an at-rule's name at
a backslash and opens a comment at `\/*`, css-loader takes `xurlx(` for `url(`, and Tailwind writes
a function's name from its parts. A mockup needs only a plain part of CSS. So the sheet is cut into
tokens from its first character: closed comments and strings; plain names, with an escape only where
a class or a custom property needs one; balanced brackets; `url()` and `image-set()` each as one
token with a plain path. A path is letters, digits and `_ @ - . + , =` or a space, with no `..`, no
slash after a comma or a space, no escape and nothing encoded but `%20`. An `image-set()` holds no
`data:`, a plain type, and no name with a comma or a space in it. Vite and Tailwind read its list
with one pattern, which cuts a name at its commas where it sees no size after it, and it sees none
in `.5x` or in a `1x` on the next line: `image-set("ab, /server.key , cd.png" .5x)` published the
app's `server.key`. So a size starts with a digit, after plain spaces. `data:` names no `url()` but
a `#fragment`, in quotes or not, for Vite looks through them, and no path from the root in a
bracket. A string holds no comment mark, `url(` or at-rule that names a file, once its escapes are
undone, for Tailwind's optimiser undoes them. A custom property holds no block, where builds do not
agree on what is a comment. A comment does not end in `\*/`, which Tailwind up to 4.3.3 reads on
past, nor hold `@plugin` or `@config` with a name in quotes. An at-rule not on the list is refused
by name. A sheet cut into modules is read again as each piece.

**A part of a path that leaves its folder is refused outside the paths the first rule read.** The
rule above says how a build comes to follow a name, and it is only as good as what is known of the
builds. Review after review found one more way that a `url(` is put together from parts which are
not one. So a second rule asks nothing about names. It refuses, in a sheet or in what a class holds:

- `..` before a slash, `./`, and a slash or a dot written as `%2f`, `%5c` or `%2e`, with escapes
  undone;
- `file:` with something after it, and a path from the disk's root: any that comes first in a
  bracket or after a comma, and elsewhere one of two parts or more, such as `/etc/x` or `/.env`;
- `~` with a name after it, and `~` or `!` with a path after it (`a~pkg`, `x!pkg/a.svg`), written
  `%7e` or `%21` too: css-loader drops all before the last one, a `data:` or an `https:` as well,
  and looks for the rest among the app's packages and, with a `baseUrl`, its folders;
- in a comment, any of these in a bracket or in quotes. Other comments may quote a path, as honest
  ones do.

A path between quotes in an attribute, and a `~`, are let through where the statement turns out to
be a selector, as is any in a class's own selector, for no build opens a path in one. Of the
at-rules only `@scope`, a `@custom-variant` with no at-rule in it and a `selector()` hold one: a
`style()` in `@container` or a declaration in `@supports` is a value, and a build follows it. So
text such as `"~5.5 hrs"` or `"Wow!v2.0"` in a sheet is refused too, and passes with a space after
the mark. What this rule does not see: a path from the root of one part (`1 /x`), one after a space
in a string (`"in /docs/a"`), a package's name with no `~` (`pkg/a.svg`), and a file inside the app.
There the first rule stands alone. So each of the two is also run against the builds without the
other.

**Text that Tailwind replaces, cuts or joins is refused before it gets there.** After the eleventh
review its code was read (4.2.2 to 4.3.4), with css-loader's and Vite's own search for a `url()`,
for each place where text goes missing or lands beside other text. All of these but the
`!important` and the bracket gave a build a path from outside. Those two lose text in the same way,
and no build is known to open a file by them:

- `$'`, `` $` ``, `$&` and `$$`: up to 4.2.2 a shadow's colour is put in by a replacement where
  these stand for the text around it. A string that is all of a value may hold one (`content: '$'`),
  but in `@theme` or a function that takes a value from it.
- A word in a class that goes on after `url` or `image-set`. The same replacement puts the colour
  where its text first stands, which may be inside another word: `shadow-[0url~p/a.svg_0_~p/a.svg]`
  becomes `0urlvar(--tw-shadow-color, ~p/a.svg)`, and css-loader takes any name with `url` in it.
- `!important` before the end of a value, in a string or a bracket too: the value is cut there.
- A comment in a custom property that is more than words: Tailwind reads it as a part of the value,
  and a `)` in it closes the function it stands in.
- A `)` or a `]` in a class that closes nothing: up to 4.3.3 what stands before it is dropped.
- A `url()` in a class with anything but the start, a space, `,`, `:`, `/` or `(` before it. In a
  function named `url` alone `_` stays; in any other it is a space, and `+url(_/etc/x)` is read as
  `/etc/x`.

A class in an `@apply` is read as any other class, by the rule below, whatever its property is
called (`[x1:...]`). In a text that Tailwind scans, where minified code is full of `[x1:...]`, only
a name that a property can have counts: small letters and `-`, or `--` and what follows it to the
colon. Only the plain spaces end one, for Tailwind took a class whose name had a no-break space in
it. And it takes a class from the `[` of `a@[background:url(...)]: we`, for `@[...]` is a class of
its own only as a variant, with a class right after its colon, or before a `/`.

**Nothing completes a comment mark with its neighbour.** Tailwind writes a value where `theme()` or
`--value()` stood, and one of its arguments for some a `color-mix()` or a `var()`, so one class
could end in `u/*` and the next, or an honest comment in a sheet, in `*/rl(../x.png)`: read as one,
`url(../x.png)`. So a value neither starts nor ends with `/` or `*`, in those functions no argument
does, and in a sheet neither stands beside a `--value()` without a space. Nor may a `theme()` have
an empty fallback, or `@theme` an empty value: with nothing between them, `/` and `*` meet. An
`@source inline()` list holds no `*`, for the braces in it can put one after a `/`.

**What a build writes for a function touches no name or bracket.** `theme(--url).(../x.png)` gives
`url.(../x.png)`, which css-loader follows, and an optimiser writes `rgb(205 133 63)rl(../x.png)` as
`perurl(../x.png)`. So in a sheet no name and no bracket stands directly after a function's `)`, but
a function on the list below, which `var(` is not, after one that is not swapped for a value, for
optimisers write that, as in `translate(1px)rotate(1deg)`. No name on that list makes `url(` with a
colour or a number before it. After a `theme()` or a `color-mix()` a space, `,`, `/`, `;` or `:`
stands before the next bracket. And where Tailwind may write a value before a bracket, in a custom
property and in a function that it swaps, no word has `url` or `image-set` in it, and in a class no
word is one of them. Elsewhere `curl` and `data-url` are words like any other.

**What Tailwind scans is written the one way it reads.** It finds the `source()` of its own sheet
at a plain space and in no bracket, and scans the whole app when it finds none. So beside it stand
only one `layer` first, `theme()`, `prefix()` and `important`. It writes the braces of an `@source`
out before it looks for the folder, and `.{.,x}` is `..` then, so a brace holds plain names.

**A package is not a folder the mockup is in.** An app with a `baseUrl` finds `mockup/evil.css` in
the mockup before it looks for a package. So the first part of a package's name is compared with
each folder on the mockup's own path. A plugin's options name no path either, for a plugin may open
what an option gives.

**No text of the mockup holds a class that names a file, but a picture by a plain `url(./...)`.**
The app may have a plain `@import "tailwindcss"` of its own, which scans the generated modules, and
the mockup too when it is kept in the app's folder. So every file Tailwind would scan is read for a
class that holds CSS (`bg-[...]`, `bg-(--x,...)`, `text-sm/[...]`, `[color:...]`) or stands as a
variant (`[@container_style(...)]:flex`, where Turbopack and Lightning CSS open a `url()` too), and
so is every module the import writes, which can hold text the mockup's code put together. Which
files those are was asked of Tailwind's own scanner, 4.2.2 and 4.3.3, with each way an app may name
the mockup in an `@source` of its own. It never read a `.css` file, in small letters and with a name
before its extension. It passes over pictures, fonts, archives and `.scss` in a folder, and reads
one that a pattern such as `pages/*` names. `.scss` it also reads in a folder that an ignore file
names. So all is read but `.css`. `.mockup-engine/` is read like the rest, but for the engine that
is running. The bytes of a picture look like a class that calls a function now and then: a third of
the honest ones do. So in a file that is not UTF-8 a word counts only when it has in it a name that
a build follows, or a part of one: `url`, `image-set`, `src` or `theme` with a `(` later, `shadow`,
`composes`, `@value` or `import`, and `sourceMappingURL`: postcss before 8.5.12 opens the source map
that a comment names, wherever it is, and Tailwind writes that comment from a class. Tailwind writes
an argument where a `color-mix()` or an `--alpha()` stood, so
`color-mix(in_oklab,ur_50%,currentcolor)l(` is `url(`: both count, whatever part they hold. So does
a `../` in any function, by the second rule's reason: it asks nothing about names. A comment may
stand between the parts, and another class may close it, so the first part counts too, a `u` or an
`im` with a `/*` after it. And a build writes a colour as `peru`, so a `rl` counts after a `)` or a
comment. Of 40,253 honest pictures, fonts, PDFs and reports none was refused, before `color-mix`,
`--alpha`, `@value`, `../` and the source map were added; of 2,557 files on another machine none is
with them. Of `.git` and `node_modules` only the files directly in them are read, which
`mockup/*/*.html` reaches. The engine's own install leaves no cache of packages there, for one holds
text that looks like such a class.

**Of an app on Tailwind 3 only what the import writes is covered.** Tailwind 3 takes more text for a
class, `[x1:...]` and `text-sm/[a]url(...)` among it, and minified code has both. It scans only what
its `content` names, and that is the app's source. It writes what is after a `[` as it is, and takes
a `` ` `` for a quote, so a class can end its rule and start another:
``[x1:`}@import_'../x.js!./main.js';b{c:d]`` ran a script of the mockup's in a build with
vue-loader. So how such a text is built is not followed. No word of a module the import writes has
after a `[` what a build opens a file for: a `url()` but of the mockup's own picture, an
`image-set()`, a `src()`, an `@import` or another at-rule that names a file, `composes`,
`compose-with`, `:import`, a `from` before a file's name, a source map, a comment that webpack runs,
an `<alpha-value>`, where Tailwind 3 writes what is after the `/` of a colour, or any at-rule after
a `;`, a `{` or a `}`. Nor has it what makes a name of parts: a `theme()`, whose second argument
Tailwind 3 writes where it does not know the first, a `screen()`, for with one of the two it looks
every name up as a function and `constructor()` gives back what follows it, or the end of a name
after a comment. An own `url()` is let through only when nothing in it ends a string or a comment,
and is read for those names first: a `url('data:...')` held the `@import`. A class with a name that
Tailwind 4 does not find, `[x1:...]`, is held to the functions on the list as well. Nor does
Tailwind 3 see where a quote in a comment ends, `/*'*/`, so there a `[` and any `]:` after it in the
word are a variant. The list is what css-loader, postcss-modules, postcss-import, vue-loader,
webpack, Vite and Next.js look for, found by searching their code for it; a build tool that follows
another name needs it added. Of 4,182 JSON and YAML files none is refused for it, and of 2,257
scripts 18. The two commands that write a mockup's answers into an app as JSON ask the same. The
mockup's folder is read as Tailwind 4 reads it, so an app on Tailwind 3 must not name that folder in
its `content`.

**A path that reaches a build starts with `./`.** Where Turbopack or Vite finds no `img/a.svg`
beside the sheet, it looks for a package called `img`; with `./` neither does. That the import
copies the picture beside the sheet is not enough. An app may import the sheet into one in another
folder, and Tailwind then leaves a `url()` as it is where it stands beside an `image-set()`, in a
`cross-fade()` or in the text of an at-rule, so it is looked for beside the app's sheet. And
`split-css` puts a block two folders away from the pictures. So in a class the mockup has to write
the `./`, and in a sheet the import and `split-css` write it, from the text that was checked.
`split-css` copies the pictures beside each module, and stops when one is not there. A picture that
is not found where the app's sheet is stops the build or is left out, and no file is taken for it
but one the app has there itself.

**Such a class calls only functions on a list, each by its whole name, in a string too.** The rule
first searched a class for what names a file. An independent review got past that again and again,
each time with a real build, for the builds match by pattern: css-loader follows `urlx(`, and Vite a
`url(` inside a string. So a function that is not on the list is refused, as is a comment mark. A
name goes back to a space, a comma, a colon, a slash, a quote or a bracket, for css-loader takes
`url+(` and `url\_(` for one name; one with an escape in it, or longer than 100 characters, is
refused. A
selector (`[&:is(...)]:flex`) is held only to the names that do name a file, for no build opens a
path in one, and minified code is full of what looks like one.

**The client is not asked to sign what the import would refuse.** `check-config`, which the check
pass runs, and `signoff` apply the same rule, but for two things only the import knows: the packages
of the app, and what it writes of the fixtures and strings, which Tailwind 3 takes more of for a
class. A text refused there is changed in the mockup, and needs a new round. `split-css` applies the
rule to the whole mockup too, for it puts pictures in the app, and may run before the import does.

A path that starts with `/` used to be left alone. It named nothing the import had copied, and Vite
opens it from the root of the disk.

## Alternatives considered

### A: A tighter `node:vm` context, with nothing from outside in it

Lost: a rejected `import()` still hands the code an error made outside the context, and the next
release of node may add another way.

### B: `node --permission` around the same code

Lost: node documents it as a guard for trusted code, not a boundary against hostile code, and in
node 24 it leaves the network open.

### C: Parse the files instead of running them

Lost: fixtures are programs. They build rows in loops and dates relative to each other, and a parser
would be a new dependency that still could not read them.

### D: Launch the browser inside each caller

Lost: `signoffStatus` and the import are synchronous, and so is everything that calls them. A child
process changes none of that, for about 0.4 seconds a read.

**Why the chosen option won:** the mockup already runs in that browser in every other check, so it
gains nothing there it did not have, and a browser is the one thing the engine already carries that
is built to run a stranger's code.

### E: Compile the sheet with one parser and check what comes out

Considered for stylesheets. Lost: the app's build is not that parser. Each way past the first two
rules was a place where two builds disagree.

### F: Allow a package's path in `@plugin`, for `daisyui/theme` and the like

Lost: nothing in the sheet tells such a path from one that leads through a linked workspace into the
mockup. A mockup that is itself installed as a package is not covered: its install scripts would
run anyway.

### G: Go on closing each way a build joins a name

Lost as the only rule: it was the only one for five reviews, and each found another way. It stays as
the first of two, for it also covers a script, a scan and a file inside the app, which have no `..`.
A later review of the two together found four ways through where the first stood alone: a file of
the app by its path from the root, and a package's by its bare name.

### H: Refuse a path without `./` in a sheet, as in a class

Lost: `url(fonts/display.woff2)` is what keel's own conventions tell a designer to write, and each
signed-off mockup with a font of its own would need a new round. A browser reads both alike, so
nothing the client saw changes when the import writes it.

### I: Rewrite the paths in a split block to the import's copy

Lost: `split-css` is given the components' folder and does not know where the styles are.

## Consequences

**Easier:** one place evaluates a mockup's code. **Harder:** the import, the sign-off and
`check-config` need the pinned browser once a mockup has fixtures to read, which every installed
toolchain has. Each read takes about 0.4 seconds. Every file of the mockup is read for classes, its
own reports too: 1.1 GB of screenshots in `.mockup-engine/` take 7 seconds. **Must stay true:**
nothing here uses `node:vm`, and no caller believes the answer. The page is the mockup's, so its
code can make the reader say anything: a caller checks for itself whatever it uses as a path, a name
or code, as the import does with locale codes.

**No network** takes three settings, and each closes what the others leave. The page is offline. The
browser resolves no address, which stops WebRTC over TCP. And WebRTC may use no UDP but a proxy's,
of which there is none: it still opens sockets of its own, but gathers no address and sends nothing.
With the first two alone, datagrams left some reads as the browser closed.

**Harder for a mockup:** a sheet with an at-rule that is new, or CSS written in an unusual way, is
refused until it is written plainly or the list in `lib/sheets.mjs` gains it. Of 1,405 published
sheets on one machine, 52 were refused, before an `@import` was held to the four sheets: for paths
that leave their folder or start at the root, for Tailwind's own sheets with no `source(none)`, two
for an escaped bracket in a class name, and two that are saved error pages. Of 137,258 published
scripts, pages and documents, 43 were refused for a class, none of them a class someone wrote. A
`theme()` in a class in a fixture, as `h-[calc(100dvh-theme(spacing.16))]`, is refused by the
import, and so is an `if()` with a `;` in a sheet. A class or a sheet that calls a function CSS
gains later is refused until the list has it. Holding a sheet's values to that list, and an
`image-set()` to a declaration of its own, refused none of 1,913 published sheets that passed
before. A sheet in the app is no longer the mockup's byte for byte: a path gains `./`, and a byte
that is not UTF-8 is written as the replacement character. A plugin that is reached only by a
package's path has to be added to the app's own sheet instead. So has a package's sheet that is not
at its top, as `leaflet/dist/leaflet.css`. A sheet of the mockup's own that is none of the four, as
`./fonts.css`, is refused where one imports it: it was never copied. A mockup in a folder called as
a package it uses cannot name that package.

**Not covered:** what an app's own plugins and settings do with a sheet that is read plainly. A file
or a folder of the app's that is called as a package it declares: a build with a `baseUrl` may look
there first, and Vite 8 with Tailwind's plugin took the app's own `declared.css` for `@import
"declared"`. A mockup that someone changes while the import reads it. A picture or a font that the
app itself has beside its sheet or below it: a class can name one by `url(./...)`, and the build
then publishes it. An app whose own sheet has Tailwind read further down the mockup's `node_modules`
than its first folder: reading it all would refuse every mockup that has Tailwind installed, for
Tailwind's own code looks like such a class. A flaw in the browser itself. Playwright starts it
without the system's own sandbox, here as in every other check, because that sandbox does not start
in many containers. On Windows a reader whose command was stopped is not told so, and ends at its 30
seconds.

## Verification

`scripts/test/mockup-code.test.mjs` puts code in each of the four files that writes a file through
any node object it can reach and asks a local server for a page, and shows neither happens from the
import, the inventory or the sign-off. A file that never ends is stopped at the limit and named, and
`stop-signal.test.mjs` stops the inventory in the middle of one and finds no reader and no browser
left. Another case holds the page open and tries WebRTC over TCP
and UDP. Datagrams that leave as the browser closes come too seldom for a test to wait for, so a
third asks the page which addresses WebRTC gathered, and there are none. It also fails where a
script, a template or a skill's reference uses `node:vm`. `import-strings.test.mjs` has pages that
lie about their locale codes. `sheets.test.mjs` holds the sheets and classes with which a real build
opened a file or ran a script. The rule was also run against the builds with random sheets and
classes it accepts. That found leaks, each now a case there. Such a run shows no more than what its
generator can write: seven times a review found ways through that the runs before it had not tried,
and others were found by reading Tailwind's code and by building what a review had not. So each of
the two rules is also run alone. The plan of 2026-12-28 for names has the numbers.
