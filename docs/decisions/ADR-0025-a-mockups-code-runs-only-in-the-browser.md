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
`readMockupCode` in `lib/fixtures.mjs`. An app gets answers, as JSON it keeps: `seed/fixtures.json`
for the backend, `tests/mockup-oracle.json` for the format test. The command that writes each reads
its text for classes first, for an app's Tailwind may scan it (below).

**A stylesheet handed to an app names only what goes with it, for a build opens the files it names
and Tailwind runs its plugins.** `lib/sheets.mjs` holds the rule. In a sheet that `import-mockup` or
`split-css` hands the app:

- a `url()` or an `image-set()` names a font or an image in `assets/`, by its extension, and those
  are copied beside the sheet. One that starts with `//`, `http://`, `https://` or `data:`, in lower
  case and with no `..`, or that is empty or a `#fragment`, names no file. Vite opened
  `HTTPS://x/../../../o.png` as a path.
- an `@import` or an `@reference` names a sheet beside it, a package, one `.css` file at a package's
  top, or a remote sheet by `http://` or `https://`, never an image: a build reads what it names as
  a sheet, whatever it is called. Tailwind opens `//etc/x.css` from the root of the disk.
- `@plugin` and `@config` name a package in quotes, with no path after it. npm links the packages of
  a workspace into `node_modules`, the app among them, so `app/mockups/m/assets/evil.mjs` is a
  script of the mockup's, and a build ran it.
- `tailwindcss` is imported with `source(none)`, or with a `source()` in `../components` or
  `../pages`, and `@source` names those two or a folder in one. Tailwind makes CSS of any text it
  scans, so `bg-[url(../../../notes.txt)]` in a page of the mockup or in its strings had the build
  publish that file. The last part of what is scanned is a folder, `**/*`, or files by an extension
  that is no picture's: Tailwind passes over a picture in a folder, but not one that `img/*` names,
  and it took a class from the bytes of one.
- `@value`, `composes`, `:import` and `from "..."` are refused: they do nothing in a mockup in a
  browser, and a build of CSS modules follows them.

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
`perurl(../x.png)`. So in a sheet no name and no bracket stands directly after a function's `)`,
with two exceptions that optimisers write: `var(`, which ends no name, and a function on the list
below after one that is not swapped for a value, as in `translate(1px)rotate(1deg)`. No name on that
list makes `url(` with a colour or a number before it. After a `theme()` or a `color-mix()` a space,
`,`, `/`, `;` or `:` stands before the next bracket. And where Tailwind may write a value before a
bracket, in `@theme` and in a function that it swaps, no word has `url` or `image-set` in it, and in
a class no word is one of them. Elsewhere `curl` and `data-url` are words like any other.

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
`composes` or `import`. A comment may stand between the parts, and another class may close it, so
the first part counts too, a `u` or an `im` with a `/*` after it. And a build writes a colour as
`peru`, so a `rl` counts after a `)` or a comment. Of 40,253 honest pictures, fonts, PDFs and
reports none is refused then. Of `.git` and `node_modules` only the files directly in them are read,
which `mockup/*/*.html` reaches. The engine's own install leaves no cache of packages there, for one
holds text that looks like such a class.

**Of an app on Tailwind 3 only what the import writes is covered.** Tailwind 3 takes more text for a
class, `[x1:...]` and `text-sm/[a]url(...)` among it, and minified code has both. It scans only what
its `content` names, and that is the app's source. So no word of a module the import writes has a
`url()` or an `image-set()` after a `[`, but of the mockup's own picture. The mockup's folder is
read as Tailwind 4 reads it, so an app on Tailwind 3 must not name that folder in its `content`.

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
pass runs, and `signoff` apply the same rule. So does `split-css`, to the whole mockup, for it puts
pictures in the app too, and may run before the import does.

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
sheets on one machine, 52 are refused: for paths that leave their folder or start at the root, for
Tailwind's own sheets with no `source(none)`, two for an escaped bracket in a class name, and two
that are saved error pages. Of 137,258 published scripts, pages and documents, 43 are refused for a
class, none of them a class someone wrote. A class that calls a function CSS gains later is refused
until the list has it. A sheet in the app is no longer the mockup's byte for byte: a path gains
`./`, and a byte that is not UTF-8 is written as the replacement character. A plugin that is reached
only by a package's path has to be added to the app's own sheet instead. So has a package's sheet
that is not at its top, as `leaflet/dist/leaflet.css`. A mockup in a folder called as a package it
uses cannot name that package.

**Not covered:** what an app's own plugins and settings do with a sheet that is read plainly. A
picture or a font that the app itself has beside its sheet or below it: a class can name one by
`url(./...)`, and the build then publishes it. An app whose own sheet has Tailwind read further down
the mockup's `node_modules` than its first folder: reading it all would refuse every mockup that has
Tailwind installed, for Tailwind's own code looks like such a class. A flaw in the browser itself.
Playwright starts it without the system's own sandbox, here as in every other check, because that
sandbox does not start in many containers. Nor is there a time limit: a file that never ends holds
the script until it is stopped, as it did before.

## Verification

`scripts/test/mockup-code.test.mjs` puts code in each of the four files that writes a file through
any node object it can reach and asks a local server for a page, and shows neither happens from the
import, the inventory or the sign-off. Another case holds the page open and tries WebRTC over TCP
and UDP. Datagrams that leave as the browser closes come too seldom for a test to wait for, so a
third asks the page which addresses WebRTC gathered, and there are none. It also fails where a
script, a template or a skill's reference uses `node:vm`. `import-strings.test.mjs` has pages that
lie about their locale codes. `sheets.test.mjs` holds the sheets and classes with which a real build
opened a file or ran a script. The rule was also run against the builds with random sheets and
classes it accepts. That found leaks, each now a case there. Such a run shows no more than what its
generator can write: seven times a review found ways through that the runs before it had not tried,
and others were found by reading Tailwind's code and by building what a review had not. So each of
the two rules is also run alone. The plan of 2026-12-28 for names has the numbers.
