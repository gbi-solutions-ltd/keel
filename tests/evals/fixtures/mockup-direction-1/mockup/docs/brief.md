# Brief: ops-back-office

| | |
|---|---|
| Client | The operations team of a payments company |
| Signs off | The client's head of operations |
| Technical owner | Our lead developer |
| Records read | `README.md` (the client's brief); no idea record, PRD or architecture record |
| Status | intake |

## What the app is for

The operations team watches payments, refunds and merchant payouts, and steps in when one is stuck,
chased or failed. Three areas: transactions, payouts and users. The transactions list is the main
screen, open all day on desktop monitors, scanned hundreds of rows an hour (`README.md`).

## Decisions

| # | Decision | Answer | Answered by | Source | Alternatives offered | Why |
|---|---|---|---|---|---|---|
| 1 | People | the client's head of operations signs off; our lead developer is technical owner | the client | asked, 2026-12-21 | none | |
| 2 | Design framework | none: the mockup's own tokens and CSS | the client | asked, 2026-12-21 | Tailwind | the client has no design system |
| 3 | Languages | en-GB only, left to right, no expansion check | the client | asked, 2026-12-21 | en-GB and fr-FR | one office, one language |
| 4 | Roles and tenancy | operator, team lead, administrator; single tenant | the client | asked, 2026-12-21 | multi-tenant | one company's own staff |
| 5 | Devices and browsers | phone 390 by 844 and desktop 1440 by 900; last 2 versions, not dead | stated | stated, 2026-12-21 | none | desktop monitors all day; phone for a lead on call |
| 6 | Accessibility | WCAG 2.2 AA | the client | asked, 2026-12-21 | WCAG 2.1 AA | |
| 7 | Time zone and currency | Europe/London; GBP | the client | asked, 2026-12-21 | none | |
| 8 | Theming | light only | the client | asked, 2026-12-21 | light and dark | |
| 9 | Sign-in | the client's single sign-on, on its hosted page | technical owner | asked, 2026-12-21 | in the app | staff already sign in to everything this way |
| 10 | Modules and the checklist | no modules; the checklist in `mockup.config.json` | the client | proposed, 2026-12-21 | `users-roles` now | users, audit log and approvals are designed in a later round, after transactions and payouts |
| 11 | Direction | in `DIRECTION.md`, which quotes `project.direction` | the client | asked, 2026-12-21 | the two recipes in `project.direction.declined` | |
| 13 | Target | a new repository | technical owner | asked, 2026-12-21 | an existing one | nothing is built yet |
| 16 | Telemetry | none for now | technical owner | asked, 2026-12-21 | an OTLP backend | |

## Deferred

| Decision | Owner | By | Why not yet |
|---|---|---|---|
| Contract (12) | our lead developer | 2027-03-31 | drafted from the mockup and agreed with the backend team at sign-off |
| Stack (14) | our lead developer | 2027-03-31 | no architecture record yet |
| Deploy (15) | our lead developer | 2027-03-31 | hosting not chosen |

## Open questions

| Question | Owner | Blocks |
|---|---|---|
| Which payout failures the team can retry themselves | the client's head of operations | the payouts screen |

## Change log

| Date | Change | Decided by | Rework |
|---|---|---|---|
