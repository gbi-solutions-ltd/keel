# Frontend standard

Read this when the project has a browser UI: `profile.stack.has_ui` is true and
`profile.stack.framework` is not `flutter`.

## Components: build the shared one first

The failure is not writing a bad component, it is writing the fourth copy of a good one. By then
each copy has diverged and none can be changed safely.

**The rule: the second time you need something, extract it.** Not the third. The second occurrence is
where the shape becomes clear and the cost of extraction is still one file.

| Layer | Holds | Knows about |
|---|---|---|
| Primitives | Button, Input, Select, Modal, Table, Badge | Nothing. No domain, no fetching, no routing |
| Composites | DataTable, FormField, ConfirmDialog | Primitives only |
| Domain | PayoutTable, MerchantForm | Composites, and its own domain types |
| Layout | The shell: header, navigation, page frame | Domain and below, and the route table |
| Pages | Route entry points | Everything below, plus data fetching |

A primitive importing a domain type is the boundary breaking, and it is how a design system becomes
unforkable. Check the import direction, not the folder names.

**Before writing any component, search for it.** `grep -ri "button" src/components` costs seconds. A
codebase with `Button`, `AppButton`, and `PrimaryButton` did not decide to have three; nobody looked.

## Theming: a font or colour change touches one file

The test for a theming strategy is concrete: **if the brand colour changes, how many files change?**
The answer must be one. If it is more than five, there is no theming strategy, there is a convention
that people mostly follow.

- **Tokens in one place**, as CSS custom properties or a single theme object. Colour, spacing, radius,
  font family, font size, shadow, z-index.
- **Components reference tokens only.** Never a hex code, never a raw pixel value, never a font name
  in a component file.
- **Semantic names, not literal ones.** `--color-danger`, not `--color-red`. When danger becomes
  orange, a literal name forces a rename across the codebase or leaves a lie in it.
- **Dark mode, if wanted, is a token swap**, not a second set of components. Decide this at the start;
  retrofitting it means auditing every component.
- **One mechanism.** Tailwind config, or CSS variables, or a theme provider. Two mechanisms means a
  colour change touches both and someone forgets one.

Enforce it: a lint rule banning hex colours and raw font declarations outside the token file. This is
mechanical, so it belongs in the linter rather than in prose.

## Accessibility: it is cheap while building and expensive to retrofit

The failure is the same shape as theming. Nobody sets out to build an unusable interface; they build
forty components without thinking about it, and then fixing it means auditing all forty.

**Use the element that already does the job.** A `<button>` is focusable, activates on Enter and
Space, announces itself as a button, and works with every assistive technology. A `<div onClick>`
does none of that and needs four attributes and two handlers to imitate it, which is why the
imitation is usually incomplete. The same for `<a>` for navigation, `<label>` for form fields,
`<table>` for tabular data, and the real heading levels.

**Everything works from the keyboard**, because that is the floor and it is also the cheapest thing
to check: tab through the page. Every interactive element must be reachable, in an order that makes
sense, with a visible focus indicator. Never remove the focus outline without replacing it with
something at least as visible; `outline: none` with no replacement is the single most common
accessibility defect there is.

**Focus is managed at the moments the page changes under the user.** Opening a modal moves focus into
it and traps it there; closing it returns focus to whatever opened it. A route change moves focus to
the new heading. Without this a keyboard user is left on an element that no longer exists and a
screen reader user is not told anything happened.

**Every input has a real label**, associated by `for` and `id`. A placeholder is not a label: it
disappears on typing, it fails contrast in most designs, and it is not reliably announced. An icon
button has an accessible name, from visually hidden text or `aria-label`.

**Colour is never the only signal.** An error shown as a red border and nothing else does not exist
for a colour blind user, and roughly one in twelve men is. Add text, an icon, or both. Contrast is
4.5:1 for body text and 3:1 for large text and interactive boundaries, and it is a token decision
made once rather than a per-component argument.

**Announce what changes without a page load.** A validation error, a toast, or a loading state that
appears silently is invisible to a screen reader. A live region, used sparingly, is the mechanism.

**Prefer no ARIA to wrong ARIA.** An incorrect `role` overrides correct native semantics and makes
the element less usable than the plain one. Reach for ARIA when there is genuinely no native element,
not as decoration.

**Respect the user's stated preferences**, which the browser already tells you: reduced motion, and
the colour scheme the theming section above is built around.

Enforce what a tool can: an accessibility linter for the framework in use, plus an automated check in
CI. Be honest about what that catches, which is roughly a third of real defects, all of them the
mechanical third. Tabbing through the page catches the rest, and it takes a minute.

## Responsive layout: the narrow screen is the design, not the afterthought

The failure is a layout designed at desktop width and squeezed down with `max-width` queries. It
looks right at the two widths someone checked and breaks at every width between, and for an
audience mostly on phones, the broken one is the common one.

- **Mobile first.** Base rules are the narrow layout; `min-width` queries add the wider one. *Why: a
  rule added for a wider screen can only make that screen better. A rule taken away for a narrower
  one has to anticipate every element it might squeeze, and it is the one that misses.*
- **One breakpoint list, in the token file**, written literally in queries because a custom property
  cannot appear in a media query. *Why: breakpoints chosen per component drift until two cards side
  by side change layout at different widths.*
- **No horizontal page scroll at any width down to 320px.** Wide content, a table above all, scrolls
  inside its own container. *Why: a page that scrolls sideways hides content the user does not know
  is there, and 320px is a real phone held in a real hand, not a test fixture.*
- **Touch targets at least 24 by 24 CSS pixels, or spaced so a 24px circle on each touches no other**
  (WCAG 2.5.8), **and 44px for controls on a touch screen.** *Why: below that, a tap lands on the
  neighbour. On a payment screen the neighbour can be the wrong amount.*
- **The narrow layout is signed off as explicitly as the wide one.** *Why: a client who approves only
  a desktop screenshot has approved nothing about the screen most of their users see.*

Enforce it: a browser check across every screen at each signed-off width and at 320px, failing on
horizontal overflow and on crowded undersized targets. axe's `target-size` rule covers the
crowding.

## Security

The browser is a hostile environment and the frontend is the part an attacker can read.

**Tokens.** An access token in `localStorage` is readable by any XSS on the page, including one in a
dependency. Prefer an `HttpOnly`, `Secure`, `SameSite` cookie set by the server. Where a bearer token
in JavaScript is unavoidable, keep it in memory only, accept that a refresh loses it, and keep the
refresh token in an `HttpOnly` cookie.

Never put a token in a URL. It reaches logs, the referrer header, and browser history.

**CSRF.** Cookie authentication needs CSRF protection; bearer headers do not. On every
state-changing endpoint, sign-in included, the server checks one of two things, and no `GET` changes
state:

- **A token** bound to the session, sent back in a header.
- **Where the request came from.** Accept an `Origin` that is exactly one on the app's list, or a
  `Sec-Fetch-Site` of `same-origin`. Refuse everything else, a request with neither header included.
  The list is what lets `app.example.com` write to `api.example.com`. Compare whole origins, never a
  prefix or suffix.

`SameSite=Lax` or `Strict` is defence in depth, never the only control. *Why: it trusts every
subdomain, including one somebody else runs.*

**XSS.** No `dangerouslySetInnerHTML`, `v-html`, or equivalent on anything a user can influence. If
rendering HTML is genuinely required, sanitise with a maintained library, at render, and say why in a
comment. A framework escapes by default; every XSS is somewhere that default was overridden.

**Secrets.** Anything in the bundle is public, including a variable named `NEXT_PUBLIC_*` or
`VITE_*`. There is no such thing as a frontend secret. An API key that must reach a third party goes
through your own backend.

**Authorisation is not a frontend concern.** Hiding a button is a UX decision. Every check must exist
on the server, and a frontend that is the only place a permission is enforced has no permission
enforcement.

**Dependencies.** The bundle is your supply chain and it executes in your users' browsers. Pin, audit,
and be sceptical of a dependency added for one function.

**Headers**, set by the server but a frontend concern because the frontend breaks when they are wrong:
`Content-Security-Policy` without `unsafe-inline`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy`, and `Strict-Transport-Security`.

## Permission-aware UI

keel's `authorisation.md` makes the server the enforcer. These are the rules for what the UI shows.

- **One route table holds each page's permission, and the menu is built from it.** *Why: a menu kept
  beside the routes drifts until it links to a page the route refuses.*
- **Per-record actions come from the API** (`allowed_actions` on the record), never from a rule
  recomputed in the browser. *Why: "can this payment be refunded by this user" depends on
  permissions, state and separation of duties; a second copy of that policy in the UI drifts from
  the first, and the drift is invisible until someone clicks.*
- **Hide by default; disable with an explanation only when the user must know the action exists.**
  *Why: a disabled control with no reason reads as a fault and generates support tickets.*
- **Every role is reviewed**, in the design and in the visual tests. *Why: the
  role that sees least is the one nobody looked at.*

## Reports and exports

- **Exports are built server side for the whole filtered result**, as a background job with its own
  permission and an audit record. *Why: a browser export contains only the visible page, and it is
  the one path by which bulk data leaves with no server-side record.*
- **A CSV text cell starting with `=`, `+`, `-`, `@`, a tab, a carriage return or a line feed is
  prefixed with a single quote**, every text cell is wrapped in double quotes with inner ones
  doubled, and files are UTF-8 with a byte order mark. *Why: a spreadsheet runs a cell that starts
  with a formula character (CSV injection), and Excel misreads UTF-8 without the mark.*
- **A number is written as a number, never prefixed.** *Why: a quote in front of `-1250.00` makes
  the refund text, and the column no longer adds up.*
- **Offer `.xlsx` where people will edit and save the file.** Its cells carry a type, so text stays
  text. *Why: saving a CSV again in Excel can drop the quote and bring the formula back.*
- **Filters and sort live in the URL.** *Why: a report view that cannot be linked gets screenshotted
  and the screenshot goes stale.*

## Every view that loads data has four states

**The rule: loading, empty, error and ready are each designed and each tested.** *Why: the ready
state is the one everybody builds; the other three are what a new customer, a slow phone and a bad
day see.*

- **Loading** holds the shape of what is coming, so nothing moves when it arrives, and is announced.
  A filter or a page change keeps the current rows on screen.
- **Empty** says what belongs there and how to add the first one. No results for a filter is a
  different message from nothing yet.
- **Error** says what failed in our words and offers a retry. It never looks like empty. *Why: "no
  payments" shown for a failed request is a wrong answer, and somebody acts on it.*

## The first load has a budget

**The rule: a number for the JavaScript and CSS of the first load, checked in CI on the production
build.** *Why: size grows one reasonable dependency at a time, and no single change looks like the
cause.*

- **Set it from the first real build, with headroom**, for the phones the audience has. A change
  that needs more raises the number in its own diff, with the reason.
- **Routes load their own code.** A chart library is not in the sign-in page.
- **Images and late content have their space reserved**, by width and height or an aspect ratio, and
  images below the first screen load lazily. The main image does not. *Why: content that moves as
  the page loads puts a tap on the wrong control.*

## No silent failure

- **Every write's failure is shown, in our copy, where the user is looking.** Why: a mutation
  with no error handler leaves the screen claiming a change that did not happen. Check: a test
  per mutation that fails it and looks for the message; a sweep test for every data page's error
  state.
- **Only a 401 is the user's mistake.** A 5xx or network failure on sign-in is not "wrong
  password". Why: the wrong message sends users to reset a password that was fine. Check: a test.
- **Links that come from data are checked to be app paths before they are links.** Why: a stored
  URL is an open redirect waiting for one bad record. Check: a unit test of the guard.

## Sign-in and second factors in the browser

- **The browser holds no token.** Sign-in, second steps and step-ups go to the app's own API, which
  sets an `HttpOnly` session cookie. *Why: a token in script is one XSS away from theft, and the
  identity provider can change without touching the UI.*
- **The server decides when a second check is needed** and says so with a distinct error code; one
  generic guard asks for the code and retries. *Why: a client-side rule for "sensitive actions"
  drifts from the server's and is bypassable anyway.*
- **Authenticator app and email codes at least; SMS only on request, labelled less secure; recovery
  codes shown once.** *Why: SIM swap makes SMS the weakest factor, and a lost device without
  recovery codes is a support ticket.*
- **The last factor cannot be removed while a second factor is required**, and the UI says why.
  *Why: otherwise a user locks themselves out in two clicks.*
- **An idle session is warned, then ends on a page that says why.** The server owns the timeout and
  the browser mirrors it only to warn. *Why: a session that dies silently turns the next click into
  an unexplained error.*
- **A password reset request answers the same for any address**, and the server, not the browser,
  judges a password. *Why: a different answer reveals who has an account, and a browser rule is a
  copy that drifts.*

Each of these is a test.

## What review looks for

- A component that duplicates an existing one. Name both.
- A hex colour, a raw font, or a magic pixel value outside the token file.
- A token in `localStorage`, or a secret in any variable the bundler exposes (`NEXT_PUBLIC_*`,
  `VITE_*`).
- A permission enforced only by hiding UI.
- `dangerouslySetInnerHTML` with no sanitiser and no comment.
- A `div` or `span` carrying a click handler where a `button` or `a` belongs.
- `outline: none` with no visible replacement.
- An input whose only label is its placeholder, or an icon button with no accessible name.
- A modal that does not move focus in, trap it, and return it on close.
- An error or status conveyed by colour alone.
- A `max-width` media query where a `min-width` one would do.
- A breakpoint value that is not in the token file's list.
- A fixed width on a container, or a table with no scrolling container.
- An interactive element under 24px with a neighbour inside 24px.
- A menu item or link not derived from the route table.
- A per-record permission rule evaluated in frontend code.
- A view that loads data with no empty or error state, or an error that renders as empty.
- A state-changing endpoint on cookie authentication with neither a CSRF token nor an origin check.
- A new dependency in the first load, or a budget raised with no reason given.
- An image or late content with no space reserved.
