# Directions: construction recipes and the preview procedure

A direction is one recipe from this file plus a palette and type composed for the client. The
recipe fixes how five points are built: regions (how a page's areas are told apart), figures (how
headline numbers show), tables (how a list of records is laid out), the page header (the top of a
page's content, its title and actions) and navigation (how a user moves between sections). Colour
and type alone do not tell two mockups apart; construction does. Read this when choosing a
mockup's direction, before the first screen.

## The default is not a recipe

The default admin construction, the one a model builds when the look is left open, is the whole of
these five parts:

- a sidebar;
- bordered white cards for every region;
- four KPI tiles;
- a filter card above a table card;
- pastel pills.

No recipe is that construction. A recipe may use one of the parts, as editorial uses a sidebar, and
none uses more than two; each recipe names the parts it uses.

## The recipes

Six recipes: ledger, workbench, editorial, inbox, query and portal. A direction's `construction`
holds its recipe's five sentences word for word, unless the client corrects one (a fixed brand,
below). Palette, type and every detail the sentences leave open are composed for the client.

### ledger

| Point | Built as |
|---|---|
| Regions | No cards: regions are separated by hairline rules and whitespace. |
| Figures | Large numerals inline in a sentence, with the change beside them. |
| Tables | Ruled rows, no fill, figures right aligned in tabular numerals. |
| Page header | A breadcrumb strip above a title, actions at the far right of the strip. |
| Navigation | Top tabs with the section name, no sidebar. |

`layoutType`: `top-bar`. Default parts: none.
**Suits:** apps read like a statement, such as payments, billing, accounting and reporting, where
people scan long lists of amounts, with up to about seven sections. **Does not suit:** more than
seven sections, which overflow the tabs, or work that moves from one record to the next (inbox).

### workbench

| Point | Built as |
|---|---|
| Regions | Panes fill the window edge to edge with no page margin, divided by 1px rules, each pane with its own toolbar. |
| Figures | A status bar along the foot of the window holds the figures as small label and value pairs, as a code editor's does. |
| Tables | Ruled rows, no fill, figures right aligned in tabular numerals. |
| Page header | A breadcrumb strip above a title, actions at the far right of the strip. |
| Navigation | A narrow icon rail on the left, each icon labelled beneath it, the current section marked by a bar on its edge. |

`layoutType`: `rail`. Default parts: none.
**Suits:** staff who keep the app open all day and work fast on wide screens, such as operations,
support and data entry. **Does not suit:** occasional users, phone-first apps, or readers who come
for a summary (editorial).

### editorial

| Point | Built as |
|---|---|
| Regions | Full-width bands that alternate the page colour and a tinted surface, each opening with a large heading. |
| Figures | Large numerals inline in a sentence, with the change beside them. |
| Tables | Spacious two-line rows, the main value above and its details in smaller muted type below, under column headers in small capitals. |
| Page header | A display-size title with a small-capital kicker above it naming the section or period, and the actions as a row of text buttons below. |
| Navigation | A left sidebar of text links grouped under small-capital headings, with no icons. |

`layoutType`: `sidebar`. Default parts: a sidebar.
**Suits:** reading more than operating, such as reports, research, published content and summaries
for executives or a board, with few rows on a screen. **Does not suit:** dense lists scanned all
day, whose rows it makes tall, or many actions on each row.

### inbox

| Point | Built as |
|---|---|
| Regions | Two panes side by side, the list on the left and the selected record in full on the right, with no boxes inside either. |
| Figures | Counts sit on the view tabs above the list, such as "Failed 12", and sums in a total row pinned to the foot of the list. |
| Tables | Compact rows with a coloured bar on each row's left edge for its status, the selected row filled with a tint of the primary colour. |
| Page header | No page title bar: the list pane opens with the section's name and a search field, and the detail pane's header holds the record's title and its actions. |
| Navigation | A menu at the top of the list pane switches the list between sections. |

`layoutType`: `split`. Default parts: none.
**Suits:** working through items one at a time, such as reviews, approvals, disputes, support
tickets and exceptions. **Does not suit:** screens with no list to work through, such as settings
or an overview, or a phone-first app, where the two panes become one.

### query

| Point | Built as |
|---|---|
| Regions | Each region is a full-width row, its heading and a one-line note in a narrow left column and its content across the rest. |
| Figures | A full-width bar chart of the last fourteen days under the page header, with the totals written in its legend. |
| Tables | Ruled rows, no fill, figures right aligned in tabular numerals. |
| Page header | The title states the query in words, such as "Failed payments this week", each condition in it a removable token, with the actions after it on the same line. |
| Navigation | A command bar across the top: one search field, opened with the / key, that finds records and sections alike, with the sections in a menu at its left. |

`layoutType`: `top-bar`. Default parts: none.
**Suits:** people who know what they are looking for, such as analysts, support staff finding a
record by its reference, and keyboard users, in apps with many sections.
**Does not suit:** first-time or occasional users who browse to learn the app, or touch-first use.

### portal

| Point | Built as |
|---|---|
| Regions | One centred column no wider than 720px, regions stacked in it under plain headings, laid out for a phone first. |
| Figures | One lead figure set very large, with two or three supporting figures in smaller type beside it and no boxes. |
| Tables | Rows grouped under date headings that stay in view while their group scrolls, each heading carrying that day's total at its right. |
| Page header | A band in the primary colour holding the title in reversed type, with the actions as outlined buttons on the band. |
| Navigation | Top tabs with the section name, no sidebar. |

`layoutType`: `top-bar`. Default parts: none.
**Suits:** customers or members serving themselves, often on a phone, such as balances,
applications, bookings and statements, with a few tasks done often. **Does not suit:** staff
working through volume, or more than about seven sections.

## How the recipes differ

Two recipes build a point the same way only where they give it the same sentence, word for word,
so this table can be checked against the recipes. Each cell names the points the pair differs in.

| | ledger | workbench | editorial | inbox | query | portal |
|---|---|---|---|---|---|---|
| ledger | - | regions, figures, navigation | regions, tables, page header, navigation | all five | regions, figures, page header, navigation | regions, figures, tables, page header |
| workbench | regions, figures, navigation | - | all five | all five | regions, figures, page header, navigation | all five |
| editorial | regions, tables, page header, navigation | all five | - | all five | all five | all five |
| inbox | all five | all five | all five | - | all five | all five |
| query | regions, figures, page header, navigation | regions, figures, page header, navigation | all five | all five | - | all five |
| portal | regions, figures, tables, page header | all five | all five | all five | all five | - |

The fewest is 3, ledger against workbench, so any three recipes differ pairwise in 3 or more
points. A recipe added to this file keeps that true. Such a recipe is also added to `RECIPES` in
`<engine>/scripts/lib/direction-lists.mjs` and to the config schema's `recipe` enum, which a test
holds equal.

## Three previews for an open brand

The client picks a direction from three previews of their own main screen before any screen is
built. `<engine>` is the folder `keel mockup-engine path` prints; `direction.mjs` needs no
toolchain.

1. **Pick three recipes** that suit the brief, by each recipe's Suits line, and differ pairwise in
   3 or more points (the table above).
2. **Write each candidate** as `previews/<recipe>/direction.json` in the mockup folder: the
   `project.direction` shape of [mockup-config.md](mockup-config.md) without `keyScreens`, with
   `brand` `open`, the recipe's `layoutType` and five sentences, colours and type composed for the
   client, and the other two candidates in `declined`. Check it against this machine's past
   directions:

   ```bash
   node <engine>/scripts/direction.mjs check --mockup <mockup> --direction <mockup>/previews/<recipe>/direction.json
   ```

   On `repeats a direction from <day>` (exit 1), change the candidate's palette, type or recipe
   and check it again.
3. **Build each preview** in `previews/<recipe>/` as a one-page copy of the starter:
   `<engine>/templates/mockup-starter/` without its `pages/`. The client's main screen, the one the
   brief names first, is the preview's `index.html`, replacing the starter's screen index; its
   links drop the `../` a page under `pages/` uses. It runs on fixtures shaped like the brief's
   data, and all five points are visible on it; a main screen with no table gains the brief's main
   list below it. Its `assets/tokens.css` holds the candidate's colours and type, fonts loaded as
   [mockup-conventions.md](mockup-conventions.md) section 1 says, and its
   `components/AppLayout.js` builds the recipe's navigation inside the `MK.shell` contract.
4. **Serve the previews.** The command prints one URL each, such as
   `ledger: http://127.0.0.1:<port>/previews/ledger/`, and serves until stopped. Show the client
   the three, through the user, and stop it once they pick:

   ```bash
   node <engine>/scripts/direction.mjs preview --mockup <mockup>
   ```

5. **On the pick**, the chosen `direction.json` becomes `project.direction` as it stands, its
   `declined` already naming the other two, and the pick is recorded in this machine's history:

   ```bash
   node <engine>/scripts/direction.mjs record --mockup <mockup>
   ```

   Step 2's `scaffold.mjs` then copies the starter with the chosen preview's `assets/tokens.css`,
   `components/AppLayout.js` and `assets/fonts/` in place of its own, so the preview's work is kept:
   a font its `tokens.css` loads arrives with it. A preview on generic families only has no `assets/fonts/`
   and carries none.
6. **At sign-off**, delete the declined previews. Their names stay in
   `project.direction.declined`.

## One proposal for a fixed brand

When the brand or a design system is fixed, build one preview, from the recipe that fits the brand:
the one whose navigation and regions the brand already uses, or comes nearest to. Its
`direction.json` has `brand` `fixed`, the brand's colours and type, and `declined` empty. Check it,
build it and serve it as above, and state its five points, the recipe's five sentences, for the
client to accept or correct. A corrected point is rewritten in `construction`, and the preview
changed to match, before it becomes `project.direction` and is recorded; sign-off has no declined
previews to delete.
