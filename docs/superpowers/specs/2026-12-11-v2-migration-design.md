# Oswego Dining v2 - Architecture and Migration Plan

> **Order and status:** see [2026-12-16-v2-roadmap.md](2026-12-16-v2-roadmap.md). It says which step comes next and what is done; this document owns the design detail only.

## 1. Objective

Move the SUNY Oswego dining app's data pipeline off Google Apps Script and Google Sheets onto a conventional stack (Node.js and TypeScript, PostgreSQL on Supabase, GitHub Actions) while keeping the frontend, product behavior and compliance controls intact and the monthly cost at $0.

### Why this migration exists

The honest reason is engineering quality and craft, not an outage. Apps Script and Sheets work today. The goal is a better, more conventional, more testable stack that stays free and demonstrates real engineering skill (resume value). The migration is justified by that, and by the historical-data features it enables, not by a failing production system.

The two limits that look like reasons are already mitigated in the current code:

| Limit | Mitigation in place today |
|---|---|
| About 20,000 URL Fetch calls per day | `CONFIG.syncDays = 2` (today and tomorrow only), `CONFIG.scrapeFetchBudget = 17000` (scraping stops there so Chef keeps the rest), 20-hour nutrition label cache (`CONFIG.labelCacheMs`) |
| Six-minute execution limit | Resumable `ScrapeQueue` with `CONFIG.workBudgetMs = 4.5 min` per run, a 5-minute `worker` trigger and `workerKick` to continue |

Do not describe the quota or the six-minute limit as blockers in the README, the resume write-up or the ADRs. Phase 0 measures how close the current system runs to them; it does not decide whether to migrate.

### Primary objectives

- Replace Google Sheets with a transactional relational database.
- Replace Apps Script-specific scraping code with a normal Node.js runtime that is easy to run, debug and test locally.
- Improve scraping observability (per-run metrics, structured logs).
- Keep menu and nutrition history indefinitely to enable a future historical food search (supersedes the current 3-day retention, `CONFIG.retentionDays`).
- Establish whether NetNutrition `itemOid` is a stable food identity, because favorites and historical search depend on it.
- Preserve or improve frontend performance.
- Maintain a strict $0 infrastructure budget.
- Produce an architecture that demonstrates meaningful software engineering skills.

### Explicit non-goals

- Removing Google Apps Script entirely. Live hall open/closed status stays there (see section 5.1).
- Changing product behavior, the UI or the compliance copy.

---

## 2. Nonnegotiable Cost Requirements

The application must remain free to operate.

A service that is free only when usage remains below a threshold, but automatically charges for exceeding that threshold, is not acceptable unless paid usage can be explicitly disabled.

### Requirements

- No paid subscriptions.
- No automatic plan upgrades.
- No pay-as-you-go infrastructure.
- No automatic overage charges.
- No dependency on temporary promotional credits.
- No dependency on student credits that expire after graduation.
- No requirement to maintain a paid cloud billing account.
- Exhausting a quota must cause graceful degradation or temporary service suspension rather than a financial charge.
- Verify current provider pricing, free-tier restrictions and acceptable-use policies before implementation. Every number in this document about GitHub Actions minutes, Supabase storage, Supabase pausing, Vercel behavior and Gemini quotas is a planning assumption, not a fact.

Free-tier availability is not guaranteed indefinitely. The architecture must remain portable enough to migrate to alternative providers if their policies change.

---

## 3. Proposed Technology Stack

| Component | Technology |
|---|---|
| Frontend | Existing HTML, CSS and JavaScript PWA |
| Frontend hosting | Vercel Hobby |
| Backend runtime | Node.js LTS |
| Backend language | TypeScript |
| HTTP client | Native Fetch / Undici |
| Cookie management | tough-cookie or equivalent |
| HTML parsing | Cheerio |
| Runtime validation | Zod |
| Database | Supabase PostgreSQL Free |
| Database access | Drizzle ORM |
| Database migrations | Drizzle Kit |
| Scheduled scraping | GitHub Actions (scrape pipeline only) |
| Live hall open/closed status | Existing Apps Script (kept, trimmed) |
| Snapshot storage | Supabase Storage Free |
| CDN and public delivery | Existing Vercel infrastructure |
| AI meal generation | Gemini Free API |
| Automated testing | Existing node:test framework. TypeScript runs under it via Node 22 type stripping (see 5.2) |
| Logging | Structured JSON logs |
| CI/CD | GitHub Actions |
| Local development | Node.js and optional Docker |
| Version control | Existing GitHub repository |

Use the existing Node.js version where supported. Upgrade to a newer LTS version only if necessary.

Do not introduce additional dependencies without a clear engineering justification.

### Technologies explicitly not required

- React
- Next.js
- Kubernetes
- Redis
- Kafka
- RabbitMQ
- GraphQL
- Microservices
- Vector databases
- Selenium
- Playwright
- Dedicated virtual machines
- Paid cloud services

The application should remain a modular monolith with a scheduled data-processing pipeline and a static frontend.

---

## 4. Existing Architecture

The current application consists of:

- CBORD NetNutrition as the upstream data source.
- Google Apps Script as the scraping and backend runtime.
- Google Sheets as persistent storage.
- A resumable scraping queue.
- Cookie-based NetNutrition session management.
- Nutrition and ingredient parsers.
- Deterministic food ranking.
- Beef classification.
- Allergen and dietary preference processing.
- Gemini-powered Chef recommendations.
- A read-only JSON API.
- A Vercel proxy with CDN caching.
- Browser-side menu caching.
- A service worker and installable PWA.
- Automated tests and GitHub Actions CI/CD.

The existing application already solves several difficult engineering problems. Preserve these capabilities instead of unnecessarily rebuilding them.

The primary migration targets are the Apps Script scraping runtime and the spreadsheet storage layer. The live hall status path is not a target and stays on Apps Script (section 5.1).

---

## 5. Target Architecture

```mermaid
flowchart TD
    NN[CBORD NetNutrition]
    GH[GitHub Actions Scheduler]
    SCRAPER[Node.js TypeScript Scraper]
    PARSER[Cheerio and Data Validation]
    DB[(Supabase PostgreSQL)]
    RANK[Deterministic Ranking Engine]
    CHEF[Gemini Chef Engine]
    SNAP[Snapshot Generator]
    STORAGE[Supabase Storage]
    CDN[Vercel CDN and Read Proxy]
    PWA[Existing Oswego Dining PWA]
    GAS[Apps Script live status]

    GH --> SCRAPER
    NN --> SCRAPER
    SCRAPER --> PARSER
    PARSER --> DB
    DB --> RANK
    DB --> CHEF
    DB --> SNAP
    RANK --> SNAP
    CHEF --> SNAP
    SNAP --> STORAGE
    STORAGE --> CDN
    CDN --> PWA
    NN --> GAS
    GAS --> CDN
```

### Architectural principles

1. Data collection and public data delivery must be independent.
2. The database is the source of truth.
3. Public requests should not initiate scraping.
4. Public requests should not initiate Gemini generation.
5. The frontend should primarily consume precomputed JSON snapshots.
6. Scraping failures must not take the frontend offline. Day files must not depend solely on Supabase being up (see section 11, Resilience).
7. Database credentials must never be exposed to the frontend.
8. Every operation must be repeatable without introducing duplicate records.
9. Preserve the last successfully published snapshot.
10. Maintain a single-writer architecture unless additional writers become necessary.

### 5.1 Hybrid split: Apps Script and GitHub Actions

The system is a hybrid. Each runtime owns what it is good at.

| Concern | Runtime | Notes |
|---|---|---|
| Menu, nutrition, ingredient, allergen scraping | GitHub Actions (Node.js) | New pipeline writes to Supabase |
| Ranking, Chef generation | GitHub Actions (Node.js) | Chef moves at cutover (see 15 and 19) |
| Day and ingredients files | Supabase Storage, served through Vercel | `day` and `ingredients` actions |
| Live hall open/closed badges | Apps Script | `liveTick_` in `src/Hours.js`, driven by the 5-minute `worker` trigger, stored in Script Properties (`BADGES_JSON`) |
| Hall hours | New v2 scrape pipeline (decided, see below) | pure parsers `parseMealHours` and `parseOpenWindows` from `src/Hours.js`, shipped in the day file as `hours` |
| `status` action | Apps Script | Page reads it through `READS.apiStatus` at `web/index.html:412`; routed in `api/read.js` (`SHAPES.status`, `cdnHeaderFor`) |

Why `status` stays: badges must be at most a few minutes old, which does not suit a scheduled job billed in whole minutes, and Apps Script already does this with one cheap home-page fetch per 4 minutes (`BADGE_EVERY_MS_`).

Hours decided (owner, 2026-12-15): today `hours` reaches the page only inside the day file (`boot.hours`, built by `hoursFor_`), not through `status` (`statusPayload_` returns badges only). The new v2 scraper collects hall hours along with menus: it parses `hours` and `mealEnds` from the NetNutrition home page it already fetches, reusing the pure parsers in `src/Hours.js` (`parseMealHours`, `parseOpenWindows`), and ships them in the day file as today, so Actions never calls Apps Script. Apps Script keeps only the live Open/Closed `status` badges (5-minute `worker` trigger). Record the choice in an ADR.

Routing in `api/read.js`:

- `status` always goes to Apps Script (`EXEC_URL`, unchanged).
- `day` and `ingredients` go to the upstream chosen by the env var `READ_UPSTREAM`: `gas` (today's behavior, default) or `v2` (the new snapshot store).
- Keep the existing argument allowlist (`SHAPES`) for every action. Rollback is flipping `READ_UPSTREAM` back to `gas`. Vercel applies an environment variable change on the next deployment or an instant rollback of the previous deployment; verify current behavior before relying on it.
- Cache headers keep today's semantics (`cdnHeaderFor`: `s-maxage=300, stale-while-revalidate=3600` for complete answers, `s-maxage=60` for half-built days and `status`, `no-store` for errors).

What stays in Apps Script, permanently:

- The existing deployment (ID in `.github/workflows/deploy-apps-script.yml` and `AGENTS.md`). Never create a new deployment; the page and `api/read.js` call that URL.
- The `deploy-apps-script` GitHub workflow.
- The status code path: `Hours.js`, the `worker` trigger, `NnClient.js`, `Config.js` units, `Triggers.js` and `Api.js` for `status`.

The Apps Script page host: `doGet` in `src/Api.js` (lines 151-161) also serves the whole page through `HtmlService` from `src/Index.html` (generated by `npm run sync:gas`), and the page then uses `google.script.run` against Apps Script data. After cutover that copy would show data from a scraper that is no longer the source of truth. Decision: once `READ_UPSTREAM=v2` is stable, `doGet` without an `action` returns a small stub that sends the visitor to https://oswego-dining.vercel.app (HtmlService cannot issue an HTTP redirect, so use a `meta refresh` plus a link). `src/Index.html`, `npm run sync:gas`'s Index output and `tests/ui-sync.test.js` are retired in the same change; `web/sw.js` VERSION stamping must still work, so keep the stamping part of the script. Until then the Apps Script page keeps working as the rollback host.

GitHub Actions budget for the scrape pipeline: owner decision (2026-12-16) is that the repository becomes public, for resume visibility and because standard GitHub-hosted runners are free for public repositories. Before it is made public, scan the full git history for secrets (section 9, Public repository). Keep the schedule lean anyway (see section 9).

### 5.2 Reuse of existing logic and one authoritative ranker

Do not write a parallel TypeScript port of the product logic while the old backend is live. Two rankers that can drift would invalidate the regression comparison.

The pure files in `src/` (`Config.js`, `Rank.js`, `ChefLogic.js`, `ServiceDay.js`, `Parse.js`, `Label.js`, `Allergen.js`, `Beef.js`, and the parsers in `Hours.js`) are global-scope scripts with no `module.exports`; `tests/load.js` loads them into one `vm` context. The new backend does the same through a small typed bridge (for example `backend/src/domain/legacy.ts`) that loads those exact files and exposes typed wrappers. Result: one ranker, one beef classifier, one Chef validator, with the existing tests as the contract.

Exception: `NnClient.js` takes a synchronous `httpFn(req) -> {code, headers, body}` (Apps Script `UrlFetchApp` is synchronous). Node `fetch` is asynchronous, so write a thin async NetNutrition client with the same request order (`start`, `selectUnit`, `selectMenu`, `selectCourse`, `label`) and keep `tests/nnclient.test.js` and its fixtures as the contract for it.

When the legacy `src/` is trimmed to the status path (section 18, final phase), the domain modules leave `src/`. At that moment they move to `backend/src/domain/` with their tests in the same PR, and from then on the TypeScript copy is the only one.

TypeScript under `node:test`: run Node 22 with type stripping (`--experimental-strip-types` on older 22.x releases; unflagged from Node 22.18, verify on the pinned version). Only erasable TypeScript syntax is allowed (no `enum`, no `namespace`, no constructor parameter properties), and imports use explicit `.ts` extensions. Add `tsc --noEmit` to CI for type checking, since stripping does not check types. `npm test` keeps running `node --test` over `tests/*.test.js` and adds `backend/**/*.test.ts`. If this proves awkward, the fallback is plain JavaScript with JSDoc types; decide in an ADR.

---

---

## 6. Proposed Repository Structure

Adapt the existing repository incrementally. Do not perform a disruptive directory restructure without justification.

```text
oswego-dining/
├── web/
│   ├── index.html
│   ├── sw.js
│   ├── manifest.webmanifest
│   └── icons/
│
├── api/
│   └── read.js
│
├── backend/
│   ├── src/
│   │   ├── scraper/
│   │   │   ├── client.ts
│   │   │   ├── session.ts
│   │   │   ├── menus.ts
│   │   │   ├── courses.ts
│   │   │   ├── nutrition.ts
│   │   │   ├── parser.ts
│   │   │   └── pipeline.ts
│   │   │
│   │   ├── database/
│   │   │   ├── client.ts
│   │   │   ├── schema.ts
│   │   │   └── repositories/
│   │   │
│   │   ├── domain/              # typed bridge to src/*.js first (5.2); real modules after legacy trim
│   │   │   └── legacy.ts
│   │   │
│   │   ├── chef/
│   │   │   ├── gemini.ts
│   │   │   ├── validation.ts
│   │   │   └── generation.ts
│   │   │
│   │   ├── snapshots/
│   │   │   ├── generator.ts
│   │   │   ├── validation.ts
│   │   │   └── publisher.ts
│   │   │
│   │   ├── observability/
│   │   │   ├── logger.ts
│   │   │   └── metrics.ts
│   │   │
│   │   ├── config.ts
│   │   └── index.ts
│   │
│   ├── drizzle/
│   ├── package.json
│   └── tsconfig.json
│
├── tests/
│   ├── fixtures/
│   ├── unit/
│   ├── integration/
│   └── ui/
│
├── scripts/
├── docs/
│   ├── adr/
│   ├── architecture.md
│   ├── database.md
│   ├── operations.md
│   └── migration.md
│
├── .github/
│   └── workflows/
│       ├── ci.yml
│       ├── scrape.yml
│       └── deploy.yml
│
├── src/                     # Apps Script: authoritative domain code during migration, then trimmed to the status path
├── AGENTS.md
├── COMPLIANCE.md
├── README.md
└── vercel.json
```

Retain the legacy Apps Script implementation until the replacement backend has been validated and approved. The final phase trims `src/` to the status path; it does not remove Apps Script.

### 6.1 Architecture decision records

The existing ADRs live in `docs/adr/` (`docs/adr/` is tracked since PR #28, so a new ADR needs no `git add -f`; the specs, plans and reports under `docs/superpowers/` are gitignored and need `git add -f`).

| ADR | Today | Effect of this migration |
|---|---|---|
| 0001 static page on Vercel, Apps Script as API | Apps Script is the data API | Superseded for `day` and `ingredients`; Apps Script remains the API for `status` only |
| 0002 scrape two days with fetch budget | `syncDays 2`, `scrapeFetchBudget 17000` | Superseded: the scrape runs in Actions with its own budget and history is kept |
| 0003 shared defaults, no per-user state | No accounts | Superseded by the authentication spec (`2026-12-11-authentication-design.md`), which adds Google sign-in. This migration does not itself add accounts |
| 0004 Vercel CDN in front of Apps Script | CDN caches Apps Script answers | Superseded for `day` and `ingredients` (CDN fronts snapshot storage); still true for `status` |
| 0005 phone caches day file 4h | Phone cache keyed on `complete` | Kept; the `complete` rule is restated in section 11 |
| 0007 one day file per service date | One file per date | Kept |

Write new ADRs before the work they cover. ADR numbers are taken at write time (the next free number in `docs/adr/`); the roadmap cards name the topic, not the number. Topics and the roadmap step that writes each: TypeScript on `node:test` versus JavaScript with JSDoc (S5); Supabase and Drizzle versus alternatives (S7); history retention and storage cap (S7); hybrid split and `READ_UPSTREAM` (S9); snapshot resilience (S9); Gemini key placement and Chef in the pipeline (S10); food identity, after the spike in 8.6 (S11); the ADR superseding `docs/adr/0003` (S16). Mark superseded ADRs as superseded with a pointer to the new one; do not delete them.

### 6.2 Code organization and quality bar (public repository)

The repository is public (section 9) and is meant to be read by recruiters and interviewers. The code must be easy to navigate in five minutes and defensible line by line. These rules apply to every v2 change; CI enforces the ones marked (CI).

**Workspace and toolchain**
- One npm workspace root with `backend` as a workspace; one lockfile. Pin Node with `.nvmrc` and `engines` (Node 22 LTS).
- Root scripts are the only entry points: `npm test`, `npm run typecheck`, `npm run lint`, `npm run format`, `npm run scrape:local` (fixtures, no network), `npm run snapshot:local`.
- `npm install && npm test` must pass on a fresh clone with no secrets and no network, using recorded NetNutrition HTML fixtures (CI).
- `.env.example` lists every variable name with a one-line comment and no values.

**Module boundaries** (dependency direction is one way; enforce with a lint rule such as restricted import paths) (CI)
- `scraper/` does network I/O only and returns raw HTML.
- `scraper/parser.ts` and `domain/` are pure: no I/O, no clock, no environment reads. They hold the business rules and carry most of the tests.
- `database/repositories/` is the only code that talks to Postgres.
- `snapshots/` builds and validates the published files from repository reads.
- `index.ts` and the workflow entry points wire real dependencies (fetch, clock, database, logger) and pass them in. Nothing else constructs them, so every unit is testable with fakes.

**TypeScript and validation**
- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` on. No `any` outside `domain/legacy.ts` (section 5.2), and that file shrinks every phase (CI: `tsc --noEmit`).
- Zod validates every boundary: environment config at startup, parsed NetNutrition output, Gemini JSON, and the snapshot schema before publishing. Types come from the Zod schemas (`z.infer`), never written twice.

**Lint, format, tests**
- One lint-and-format tool, Biome (single dev dependency, no plugin tree; verify version), run in CI and as a pre-commit check (CI).
- Coverage via `node --test --experimental-test-coverage`; at least 80% lines on `parser`, `domain` and `snapshots` (CI). Do not chase coverage on thin I/O wrappers.
- Every bug fix lands with the failing test first (AGENTS.md).

**Performance**
- One keep-alive HTTP agent (Undici) per run. A small bounded worker pool for NetNutrition requests: configurable concurrency (start at 1, the existing behavior) and minimum delay between requests (section 8.7). No unbounded `Promise.all` over requests.
- Skip unchanged work: content hashes per meal and per item (section 8.4) before any parse or write.
- Database writes per meal run in one transaction with multi-row `INSERT … ON CONFLICT` statements, never one round trip per row. Every query the pipeline or the proxy runs has a supporting index; check with `EXPLAIN` in an integration test for the three hottest queries.
- Snapshots: minified JSON, short keys (section 11), served compressed by the CDN. Budget: a day file at most 150 KB gzipped (CI check on the fixture day; adjust once Phase 0 measures real sizes).
- Record per-phase timings (fetch, parse, write, publish) in `scrape_runs` so performance claims in the README come from measured data (section 21).

**Errors and logs**
- Typed error classes for expected failures (`NetNutritionSessionError`, `ParseError`, `QuotaError`). No empty `catch`; each failure logs one structured JSON line with `runId`, phase and cause, then either retries by policy or fails the run.
- Logs are public in Actions: never log secrets, tokens, cookies or personal data (section 15).

**Repository hygiene**
- Conventional Commits (already in use), small PRs with a short template (what, why, how tested), squash merge.
- No dead code, commented-out code or stray scripts. Legacy code is deleted in the phase that retires it, not left behind.
- In the final phase rename the trimmed Apps Script folder `src/` to `apps-script/` (update `.clasp.json` `rootDir`, CI paths and AGENTS.md) so the repository has one obvious `src`.
- Top-level files: `README.md`, `LICENSE` (owner to choose; MIT suggested), `SECURITY.md` (how to report a problem, contact vpatel4@oswego.edu), `AGENTS.md`, `COMPLIANCE.md`, `THIRD_PARTY_NOTICES.md`. Nothing else at the root besides config files.

**Reader-facing documentation**
- `README.md` order: one-paragraph what and why, live link, two screenshots, CI and coverage badges, architecture diagram (Mermaid, the section 5 diagram), stack table with one-line "why" per choice, key decisions linking ADRs, measured results table (section 21; no invented numbers, section 21 rule), run-locally steps, repository map.
- `docs/architecture.md`, `docs/database.md` (schema diagram), `docs/operations.md` (runbook: paused Supabase, failed scrape, rotate a key) and the ADRs are published. Internal notes stay local (see the `.gitignore` note in 6.1).

---

## 7. Database Design

Use PostgreSQL with explicit schemas, foreign keys, unique constraints, indexes and transactions.

Do not directly reproduce the spreadsheet structure without evaluating its normalization and access patterns.

Security baseline for every table: enable row-level security on all tables, or disable the Supabase Data API for the public schema, so the project's anon key can read nothing directly. The scraper connects with `DATABASE_URL` from GitHub Actions Secrets only. Public reads never touch the database (they read snapshot files).

### 7.1 Dining Halls

`dining_halls`

- id
- source_unit_id
- name
- active
- created_at
- updated_at

Support the existing three dining halls:

- Lakeside
- Pathfinder
- Cooper

### 7.2 Menus

`menus`

- id
- dining_hall_id
- source_menu_id
- service_date
- meal_type
- content_hash
- scrape_status
- last_scraped_at
- created_at
- updated_at

Create indexes for service date, dining hall and meal type.

### 7.3 Food Items

`food_items`

- id
- source_identity
- name
- normalized_name
- first_seen_at
- last_seen_at
- created_at
- updated_at

Do not assume NetNutrition detail IDs are permanent global food identifiers.

Food identity, name normalization, the matching rule and the spike that tests `itemOid` stability are owned by the favorites and push document, section 4.3 (`2026-12-11-favorites-push-design.md`). This document defines no normalization or fallback rule; `normalized_name` below is filled by the rule in that section (with its `norm_version`). Until the spike concludes (section 8.6), `source_identity` is not unique and food versions are matched by content hash within a scope, not by name.

`food_identity_log`

- observed_at
- service_date
- dining_hall_id
- meal_type
- item_oid (the NetNutrition `itemOid` as scraped)
- item_name
- normalized_name
- food_version_id (nullable)

Append-only, one row per item per scrape day (deduplicated by service date, hall, meal and `item_oid`). This is the raw input that the spike in the favorites and push document (section 4.3) reads. It exists only to answer the identity question and is small.

### 7.4 Food Versions

`food_versions`

- id
- food_item_id
- serving_text (as the dining hall prints it; the page's `servingText`)
- calories
- protein
- total_carbohydrates
- dietary_fiber
- net_carbohydrates (derived: total carbs minus fiber; the source label has no such value)
- total_fat
- total_sugars
- sodium
- ingredients
- notes (label footnotes; carried to the page with sugar and sodium in the ingredients payload)
- nutrition_status
- ingredient_status
- beef_status (`clear`, `beef` or `unknown`)
- beef_reason (text from `classifyBeef`, for example "no beef detected in ingredients")
- parser_version (`CONFIG.parserVersion`, currently `p3`)
- beef_rules_version (`BEEF_RULES_VERSION`, currently `b2`)
- row_status (the `status` column that excludes failed rows from ranking)
- content_hash
- source_detail_id
- first_seen_at
- last_verified_at
- created_at

A new version should be created when meaningful nutrition, ingredient, serving-size or allergen information changes.

Unchanged records should be reused.

Preserve source-reported missing values and qualifiers such as less than one gram.

Never convert missing nutrition information into zero.

### 7.5 Menu Items

`menu_items`

- id
- menu_id
- food_version_id
- station
- course
- course_index (scrape position; the page orders stations by it, `stationsOf_`)
- display_order
- source_detail_id
- created_at

Preserve legitimate occurrences of the same food in different stations or courses.

Do not remove menu entries solely because their nutrition or ingredient information is incomplete.

### 7.6 Allergens and Dietary Traits

`food_traits`

- id
- food_version_id
- trait_type
- source_label
- source_value

Preserve all source-reported traits, including unfamiliar ones. Keep three things apart, as `allergenFields_` in `src/Snapshot.js` does today:

- Icon traits as the dining hall lists them (`traitsJson`: allergens and diet), re-sorted with the current switch list (`splitTraits`) so rows stored before a switch existed still read right.
- Ingredient-keyword-inferred switches (`inferredSwitches(ingredientsRaw)`, wire key `ax`), stored with the version or recomputed from ingredients; never merged into the icon list.
- The beef verdict, which also feeds the Beef switch: when `beefStatus === 'beef'` and `beef` is not already inferred, add it (name-based matches such as burgers and steaks).

`allergens` stays absent when icons were never captured, so the page can tell "None listed by the dining hall" (captured, empty) from "Allergen info not available" (never captured). A version whose label never loaded has `ingredient_status` `missing`, not `ok`.

Do not infer that an item is allergen-free from the absence of an allergen icon.

### 7.7 Chef Plates

One Chef record per meal, holding up to four plates (one per goal in `CHEF_GOALS`: protein, lowcarb, lighter, tasty). Verified against `src/Chef.js` and `src/ChefLogic.js`.

`chef_plates` (one row per menu)

- id
- menu_id
- mode (`normal`, `mix` or `none`, from `chooseChefMode`)
- status (`ok`, `nomatch`, `empty` or `error`)
- title
- error (short user-facing text when `status = error`)
- model (the model that answered)
- model_trail (attempt log, for example `model:result 123ms > ...`; today's `trail`)
- goals_version (today `standard-1`; a change forces regeneration)
- input_hash (also covers the menu version, today `forUpdatedAt`)
- fail_count
- next_try_at (backoff: 15 minutes doubled per failure, capped at 6 hours, `CHEF_BACKOFF_MS_`)
- last_error
- generated_at
- validation_status

`chef_plate_goals` (one row per plate)

- id
- chef_plate_id
- goal
- dish (`bowl`, `sandwich`, `wrap`, `salad`, `plate` or `breakfast`)
- title (at most 60 characters)
- steps (up to `stepsMax`, each with station and text)
- totals (computed, never model-supplied)

`chef_plate_items`

- id
- chef_plate_goal_id
- menu_item_id
- servings (whole number, 1 to `servingsMax`)
- role (`main`, `base`, `protein`, `topping`, `sauce` or `side`)
- display_order

When every model replies with well-formed dishes that all miss their goals, the status is `nomatch` and is final until the menu changes. A failed plan keeps the previous `ok` plate when there is one and records the backoff on it.

Calculate nutrition totals from stored food records.

Do not trust model-generated nutrition totals.

### 7.8 Scrape Runs

`scrape_runs`

- id
- started_at
- completed_at
- status
- duration_ms
- request_count
- successful_requests
- failed_requests
- retry_count
- menus_discovered
- menus_completed
- food_items_discovered
- food_items_updated
- label_cache_hits
- label_cache_misses
- error_summary

Use this table for monitoring and historical operational analysis.

### 7.9 Published Snapshots

`snapshots`

- id
- service_date
- version
- storage_path
- content_hash
- size_bytes
- is_complete (the `complete` flag defined in section 11)
- validation_status
- published_at

Keep enough previous snapshots to support rollback without exhausting storage.

---

## 8. Scraping Pipeline

### 8.1 Preserve Existing NetNutrition Knowledge

The current scraper has already established:

- Cookie-based session initialization.
- Dining hall selection.
- Menu selection.
- Course and station navigation.
- Nutrition label retrieval.
- Ingredient extraction.
- Allergen and dietary trait extraction.
- Support for alternate item row formats.

Port the verified request sequence rather than rediscovering the entire website.

Inspect the existing scraper, HTML fixtures and historical engineering documentation before modifying the implementation.

### 8.2 Session Management

NetNutrition uses stateful navigation.

The scraper must:

- Maintain a cookie jar.
- Preserve cookies between related requests.
- Handle session expiration.
- Reinitialize invalid sessions.
- Maintain the required hall, menu and course selection order.
- Validate response status and expected response structure.
- Avoid logging sensitive session values. The NetNutrition session cookies are credentials for that session: never print them, never pass them through `console.log` of request objects, call `::add-mask::` on cookie values at runtime so GitHub redacts them if they leak into a log, and strip `Cookie` and `Set-Cookie` headers from anything written to a diagnostic artifact. Diagnostic artifacts hold sanitized HTML only.

Do not issue concurrent requests against a shared mutable session without verifying that the source supports this behavior.

Independent sessions may be considered for limited concurrency after testing.

### 8.3 HTML Parsing

Replace fragile regular-expression-based structural parsing with Cheerio where beneficial.

Use DOM selectors for:

- Menu groups.
- Service dates.
- Meal types.
- Courses.
- Stations.
- Food rows.
- Nutrition labels.
- Ingredients.
- Allergen icons.
- Dietary preferences.

Retain regular expressions where appropriate for parsing individual text values.

Validate the new parser against existing saved HTML fixtures.

Do not assume that hidden HTML rows represent unavailable food.

### 8.4 Incremental Scraping

Avoid downloading every nutrition label during every polling cycle.

For each execution:

1. Discover available menus.
2. Compare discovered menus with stored records.
3. Identify new, modified or expired menu data.
4. Reuse nutrition labels that remain within their validated freshness period.
5. Fetch missing, expired or potentially changed nutrition labels.
6. Compute content hashes.
7. Create new food versions only when meaningful information changes.
8. Update menu associations.
9. Recompute affected rankings.
10. Regenerate Chef plates only when necessary.
11. Validate the completed dataset.
12. Publish a new snapshot.

A content hash only detects changes in data that has actually been retrieved. It must not be treated as a substitute for periodic source revalidation.

### 8.5 Cache Policy

Start with the existing 20-hour nutrition label cache.

Evaluate actual cache hit rates and source behavior before changing the duration.

Implement configurable freshness policies for:

- Menu availability.
- Nutrition labels.
- Ingredients.
- Allergen information.
- Chef recommendations.

Ingredient and allergen freshness must not be sacrificed solely to reduce HTTP requests.

### 8.6 Food Identity Spike

Favorites and historical food search need a stable food identity. The favorites and push document owns identity, name normalization, the matching rule and the spike (`2026-12-11-favorites-push-design.md`, section 4.3). This document does not restate them, so there is one rule to keep current.

The migration's only duty is the raw input: from the first v2 scrape run, append every observation to `food_identity_log` (section 7.3) with the raw `itemOid`, raw item name, service date, hall and meal, plus `normalized_name` computed by the rule in that section. The spike runs for at least 21 days and is repeated after the next term change; the favorites and push document states both, and its Phase F0 and ADR gate decide what identity becomes. Do not build favorites or historical search on an unverified identity.

### 8.7 Rate Limiting

Having no Apps Script URL Fetch budget does not justify excessive requests to NetNutrition.

Implement:

- Configurable request rate limits.
- Conservative concurrency.
- Request timeouts.
- Exponential backoff with jitter.
- Respect for Retry-After headers.
- Bounded retries.
- Temporary suspension when repeated source failures occur.

Verify permitted automated access and redistribution before expanding scraping frequency or coverage.

Do not attempt to bypass source-imposed restrictions.

---

## 9. Scheduling Strategy

Use GitHub Actions scheduled workflows for the scrape pipeline only, subject to confirmation that the intended data collection and publication workload complies with GitHub's acceptable-use policies. Live hall open/closed status does not run here; they stay on the Apps Script 5-minute trigger (section 5.1).

### Initial schedule

- Full daily synchronization near 4:00 AM Eastern.
- Incremental refresh approximately every two hours during relevant dining hours.
- Reduced or suspended polling when dining halls are closed.
- Manual execution through workflow_dispatch.
- Notification matching runs after every scrape. One dispatch-only run at 08:00 ET sends from the latest stored data and does not scrape (favorites and push document, sections 7.5 and 16).

The existing service-day rollover remains 3:00 AM America/New_York.

Account for daylight saving time when implementing schedules.

### Workflow requirements

- Use a supported standard Linux runner.
- Configure explicit execution timeouts.
- Prevent overlapping scraping workflows.
- Store persistent state in PostgreSQL.
- Store credentials in GitHub Actions Secrets.
- Disable paid Actions spending.
- Preserve the last successful snapshot on failure.
- Upload bounded diagnostic artifacts when appropriate.
- Report failed or incomplete runs.

GitHub scheduled workflows are not guaranteed to start precisely on schedule.

GitHub disables scheduled workflows in a public repository after 60 days without repository activity. Guard against it: the publisher job's commits to a `data` branch, or a monthly keep-alive, count as activity; alert when the last successful scrape is older than 2 days.

Document a manual recovery procedure.

### Compute budget

The repository is public (owner decision, 2026-12-16), so standard GitHub-hosted runner minutes are free (verify before implementation). If it ever returns to private, the GitHub Free allowance is about 2,000 minutes per month, each job is billed rounded up to a whole minute, CI and the `deploy-apps-script` workflow share it, and the Actions budget must be set to $0 with usage stopped at the limit. The table below still guides a schedule that is polite to NetNutrition.

Example:

| Polling interval | Runtime | Monthly minutes |
|---|---:|---:|
| Every 2 hours | 2 minutes | 720 |
| Every 2 hours | 5 minutes | 1,800 |
| Every 2 hours | 10 minutes | 3,600 |
| Every 4 hours | 10 minutes | 1,800 |
| Once daily | 10 minutes | 300 |

These estimates assume a 30-day month and exclude CI, setup overhead and retries. Each run counts at least one billed minute; a 4-hour schedule of 1-minute runs is about 180 minutes per month, a 2-hour schedule about 360. A schedule that only scrapes when something can change (today and tomorrow, `CONFIG.syncDays`) and skips closed hours keeps the budget well under the allowance.

Measure actual runtime before selecting the final schedule.

### Public repository

- Before switching visibility, scan the full history for secrets (`gitleaks detect` or `trufflehog git`). A regex scan of all 147 commits on 2026-12-16 found no keys; repeat it with a real scanner.
- Secrets (Supabase service-role key, database URL, VAPID private key, Gemini key) live only in GitHub Actions secrets and Apps Script Script Properties. Workflow logs are public: never print secrets, tokens or personal data.
- Keep "Require approval for workflows from fork pull requests" on; fork pull requests get no secrets.
- Confirm the workload stays within GitHub's acceptable use for free standard runners (scheduled scraping a few times a day is light).

---

## 10. Data Integrity and Reliability

### 10.1 Transactional Updates

Use PostgreSQL transactions for related database changes.

A failed scrape must not leave the currently published menu in an inconsistent state.

Avoid holding database transactions open while waiting for external HTTP requests.

Fetch and validate data first, then perform bounded transactional writes.

### 10.2 Idempotency

Running the same scraping job multiple times must not create duplicate:

- Menus.
- Food versions.
- Menu associations.
- Chef plates.
- Published snapshots.

Use unique constraints, content hashes and PostgreSQL upserts.

### 10.3 Concurrency Control

Prevent overlapping writers using:

- GitHub Actions workflow concurrency controls.
- Database advisory locks or an equivalent durable lock when necessary.

Do not introduce an external distributed locking service.

### 10.4 Completeness Validation

Before publishing a snapshot, verify:

- Expected dining halls are represented.
- Discovered menus are accounted for.
- Courses and stations have been processed.
- Food records have valid identities.
- Missing nutrition information is explicitly represented.
- Ingredient and allergen information retains its source provenance.
- Unexpected reductions in item counts are investigated.
- Snapshot schema validation passes.

Distinguish legitimate dining hall closures from scraping failures.

Two different questions, kept separate:

- Publishable (this section): the snapshot passes schema validation and is not a regression. A meal whose scrape was complete in the currently published file must not be replaced by a less complete version of that meal.
- Complete (section 11, "Definition of complete"): a flag inside the snapshot that drives cache lifetimes. A published snapshot may have `complete: false`; that is normal early in the day.

Do not assume that every dining hall serves every meal every day.

### 10.5 Failure Recovery

If a scraping run fails:

- Preserve previously published data.
- Record the failure.
- Retry within configured limits.
- Resume incomplete work where beneficial.
- Display appropriate data freshness information.
- Never present yesterday's menu as today's menu.

---

## 11. Snapshot-Based Data Delivery

The application is primarily read-only.

There is no reason to execute complex database queries every time a user opens the application.

### Snapshot contents

The v2 day file must be wire compatible with what `dayPayloadImpl_` in `src/Snapshot.js` returns today, because the page is not changing. Keys verified against that code:

Day file (one per service date, action `day`):

| Key | Meaning |
|---|---|
| `serviceDate` | The date this file is for |
| `today` | The current service date at generation time (`boot.serviceDate`) |
| `generatedAt` | Generation time in epoch milliseconds |
| `complete` | See "Definition of complete" below |
| `halls` | `[{unitOid, hallName}]`, hall names without " Dining Hall" |
| `mealEnds` | Meal end minutes after midnight (`CONFIG.mealEnds`) |
| `rollover` | Service-day rollover minutes (`CONFIG.serviceDayRolloverMinutes`, 180) |
| `keys` | The short-key map (`PAYLOAD_KEYS_`) so the page can expand item fields |
| `allergenSwitches`, `preferenceSwitches` | Switch definitions from `src/Allergen.js` |
| `dates` | Service dates the scrape knows, from today on |
| `mealsByDate` | `{date: {unitOid: [mealName]}}` |
| `updatedAt` | Latest scrape update time |
| `hours` | Hall hours (see section 5.1) |
| `mealsByHall` | `{unitOid: [mealName]}` for this date |
| `meals` | `{"unitOid\|mealName": mealPayload}` |

Meal payload: `menuDate`, `unitOid`, `mealName`, `stations`, `all` (items under short keys, defaults and empty values omitted), `chef`, `coverage` (`scraped`, `complete`, `discovered`, `nutritionOk`, `ingredientsOk`, `updatedAt`). Per-item rank and reasons are merged into `all`; the separate `picks` list is not in the wire format.

Item short keys (`PAYLOAD_KEYS_`): `o` itemOid, `n` name, `c` station, `s` servingText, `k` kcal, `p` protein, `t` total carbs, `f` fiber, `nc` net carbs, `ft` fat, `b` beefStatus, `br` beefReason, `ns` nutritionStatus, `st` status, `r` rank, `w` reasons, `sc` nutritionScore, `a` allergens, `d` diet, `ax` inferred allergen switches, `is` ingredientStatus. Absent keys mean the defaults (`status ok`, `nutritionStatus ok`, `beefStatus clear`, `beefReason` "no beef detected in ingredients", `ingredientStatus ok`).

Ingredients file (action `ingredients`, args date, unitOid, mealName): `{i, l}` where `i` maps itemOid to the ingredient text and `l` maps itemOid to extra label values `sg` (sugar), `so` (sodium) and `nt` (notes). Sugar, sodium and notes are only in this payload, so it must be generated from the stored food versions, not dropped.

Chef block inside a meal: `mode`, `title`, `status`, `error`, `generatedAt`, `items`, `totals`, `plates` (per-goal plates with dish, steps and roles).

Do not rename or reshape these keys in v2. Any new field is additive, and `tests/api.test.js`, `tests/snapshot.test.js` and `tests/proxy.test.js` are the compatibility contract. Verify field-by-field against the code before changing the generator.

### Definition of complete

One rule, taken from today's behavior (`dayComplete_`, `src/Snapshot.js`) and kept unchanged so the CDN lifetime, the phone cache and the page agree:

A day file is `complete: true` only when it lists at least one meal and, for every listed meal of every hall, the meal's scrape is complete (`coverage.complete === true`) and the meal either has a Chef plate whose status is not `error` or has already ended today (`minutes >= mealEnds[meal]`, evaluated in New York time with the 3:00 a.m. rollover; for dates other than today the ended exception does not apply). An `error` Chef plate keeps the day incomplete because it retries in about 15 minutes, so the phone must not trust the file for 4 hours.

What the flag drives, all of which must keep working:

- CDN: `api/read.js` `cdnHeaderFor` gives complete answers `s-maxage=300, stale-while-revalidate=3600` and `complete === false` answers `s-maxage=60`.
- Phone cache: the page keeps a complete day file for 4 hours (ADR 0005) and a half-built one briefly.
- Warm cache today: complete files live 6 hours, half-built ones 5 minutes (`putDay_`).

In v2 the publisher recomputes `complete` with this rule, writes it into the file and into `snapshots.is_complete`, and republishes the day file as soon as a scrape or a Chef plate finishes, as the Apps Script worker does today. If the Chef status model changes, change this rule and its tests in the same PR.

### Publication strategy

1. Generate the snapshot.
2. Validate its schema and completeness.
3. Upload it to a versioned storage path.
4. Verify that the uploaded object is readable.
5. Update the current snapshot reference.
6. Retain the previous valid version.

The current snapshot reference must not point to an incomplete or missing object.

Use immutable versioned snapshot paths and a small current-version manifest.

### Frontend compatibility

Preserve the existing public API contract where practical.

The existing frontend primarily consumes:

- `day`
- `ingredients`

Adapt the Vercel proxy so `day` and `ingredients` retrieve precomputed data when `READ_UPSTREAM=v2` (section 5.1), while `status` still goes to Apps Script.

Retain the existing response envelope:

```json
{
  "ok": true,
  "data": {}
}
```

Preserve existing error handling and cache semantics.

### Caching

Retain or improve:

- Vercel CDN caching.
- Browser-side menu caching.
- Stale-while-revalidate behavior.
- Service worker application-shell caching.
- Existing request timeout behavior.

Use immutable caching for versioned snapshots and shorter cache lifetimes for the current-version manifest.

Do not introduce Redis.

### Resilience: snapshots must not depend solely on Supabase

Supabase can be paused, over quota or down. The snapshot must stay readable anyway (principle 6). Requirements:

- Read-only public delivery uses the public object URL; it needs no key and no database.
- Vercel's CDN keeps serving the last good answer when the origin fails: add `stale-if-error` to the CDN cache header alongside `stale-while-revalidate` (verify current Vercel support and limits). This bounds how long an outage is masked, so it is not enough alone.
- Keep a second copy of the current and next day files outside Supabase. Candidates, to be settled in an ADR: a `data` branch or release asset in the GitHub repository fetched by the publisher job, or a static copy committed into a Vercel deployment. Verify size limits and free-tier terms for whichever is chosen. The proxy falls back to the second copy when the primary read fails.
- During dual-run and until Phase 9, a failed v2 read may fall back to Apps Script `day` (clearly logged), so a Supabase outage does not blank the page.
- Never serve yesterday's menu as today's: every file carries `serviceDate`, and the page rejects a file whose `serviceDate` differs from the date it asked for (`web/index.html`, around line 1950).

---

## 12. Gemini Chef Architecture

Preserve the existing Chef functionality and validation mechanisms.

### Requirements

- Generate recommendations from real menu items.
- Use structured model output.
- Validate every referenced menu item.
- Reject unknown food IDs.
- Enforce existing serving limits.
- Recompute nutrition totals from database records.
- Preserve existing eligibility rules.
- Retain model fallback where supported.
- Implement bounded retries and backoff.
- Never expose the Gemini API key.
- Never submit personal user information.
- Reuse `src/ChefLogic.js` (`buildChefRequest`, `validateChefOutput`, `plateFrom_`) and the retry and backoff rules of `src/Chef.js` unchanged. The v2 generator persists the same fields (section 7.7): per-goal plates, mode, status, dish, role, steps, backoff, `goals_version` and the model trail.
- The Gemini key lives in exactly one place at a time (section 15). Chef generation moves to Actions at cutover, not before.

### Generation optimization

Calculate an input hash from the eligible menu items and relevant configuration.

If the input has not changed (same menu version, same `goals_version`), reuse the existing valid Chef recommendations.

Do not regenerate Chef plates on every scrape or every frontend request.

### Graceful degradation

If Gemini is unavailable or its free quota is exhausted:

- Menu must continue working.
- Picks must continue working.
- My Plate must continue working.
- Existing Chef recommendations may remain available only when still valid for the current menu.
- Otherwise, show an appropriate unavailable state.

AI functionality must not be a critical dependency for the application.

Verify actual Gemini model availability and free-tier quotas rather than relying exclusively on historical documentation.

---

## 13. Preserve Existing Product Requirements

The migration is an infrastructure change, not a product redesign.

Preserve:

- Menu.
- Picks.
- Chef.
- My Plate.
- Existing nutrition labels.
- Allergen filtering.
- Dietary preference filtering.
- Existing beef classification behavior.
- Ingredient uncertainty indicators.
- Existing disclaimers.
- Accessibility controls.
- Mobile-first design.
- PWA installation.
- Existing service-day behavior.
- Browser-side privacy controls.
- Existing contact and reporting functionality.

Do not reintroduce personal calorie or macro targets.

This migration adds no user accounts, food consumption tracking or server-side personal profiles. Google sign-in and favorites are specified separately (`2026-12-11-authentication-design.md`, `2026-12-11-favorites-push-design.md`) and are out of scope here, except that the schema must not make them harder.

Do not remove beef-containing foods from the full Menu view.

Do not present foods as allergen-free or safe based on incomplete source information.

The newer README, AGENTS.md and COMPLIANCE.md take precedence over outdated prototype product requirements in AGENT_HANDOFF.md.

If documentation conflicts with the actual implementation, investigate and document the discrepancy before making changes.

---

## 14. Free-Tier Resource Management

### Supabase PostgreSQL

Planning assumption: approximately 500 MB of database storage on the free plan (verify before implementation).

Menu and nutrition history is kept indefinitely, to power a future historical food search. This supersedes today's 3-day retention (`CONFIG.retentionDays = 3`, applied by `pruneStore_` to the Sheets store).

Storage estimate, order of magnitude only, to be replaced by measurement in Phase 3:

- About 1,500 menu rows per day (menu items across three halls and all meals).
- Food versions are deduplicated by content hash, so a food that does not change costs one `menu_items` row per appearance and no new version.
- At roughly 100 to 150 bytes per `menu_items` row including indexes, a year of menu rows is about 55 to 80 MB. New food versions, Chef plates and scrape run logs add a few tens of MB. Planning figure: roughly 100 MB per year, so about five years before the 500 MB cap if nothing else grows. Verify with `pg_total_relation_size` after the first month and extrapolate.

Implement:

- Database size monitoring.
- Efficient data types.
- Appropriate indexes.
- Deduplication.
- Bounded operational logs.
- Historical data retention policies.
- Periodic storage reports.

Do not store raw HTML responses indefinitely.

### Supabase Storage

Planning assumption: approximately 1 GB of file storage.

Implement:

- Snapshot version retention.
- Automatic removal of expired snapshots.
- Protection against deleting the current valid snapshot.
- Content compression where appropriate.
- Storage usage monitoring.

### Bandwidth

Minimize origin bandwidth through:

- CDN caching.
- Browser caching.
- Immutable snapshot URLs.
- Compact JSON payloads.
- Compression.
- Separate ingredient retrieval where beneficial.

### Suggested initial retention policy

| Data | Retention |
|---|---|
| Current menu data | Always retain |
| Food versions | Keep indefinitely |
| Menu associations (`menu_items`, `menus`) | Keep indefinitely (history) |
| Identity log (`food_identity_log`) | Keep until the identity ADR is accepted and the post-term-change recheck (favorites and push document, section 4.3) is done, then keep only if it is small |
| Chef plates | Keep the last 30 days; older plates are regenerable noise |
| Detailed scrape logs | 30 days |
| Aggregated scrape metrics | 12 months |
| Published snapshots (day files) | Last 7 days plus the last valid version |
| Raw HTML | Selected debugging fixtures only |
| Failed job artifacts | 7 days |

These are initial engineering defaults, not fixed product requirements. Adjust them based on measured storage growth.

### Near the storage cap

History is optional; the current menu and nutrition records are not. When the database nears its cap, act in this order and stop as soon as usage is safe:

1. Drop low-value operational data first: expired Chef plates, scrape logs, identity log rows already analyzed.
2. Export old `menu_items` rows (and the food versions only they reference) as compressed files (for example JSON Lines) to the second store, keep a manifest, then delete them from Postgres. Export before delete, and verify the export is readable.
3. Collapse history of unchanged foods further (keep first and last seen, not every appearance), only if the historical search design allows it.
4. Move the archive to another free provider. Never upgrade to a paid plan and never delete currently required records to make room.

### Project inactivity

Supabase free projects can be paused after a period of inactivity (verify the current rule and period). The daily scrape writes should count as activity and keep the project active; confirm this after the first weeks by watching for a pause notice. Alert if the scrape pipeline has not written for several days, because that is both an outage and a pause risk. A paused project must not take the page down: snapshot delivery works without it (section 11, Resilience), and restoring the project is a documented manual step in `docs/operations.md`.

### Resource thresholds

- At 70% usage: emit a warning.
- At 85% usage: review retention and cleanup.
- At 95% usage: suspend nonessential work (historical writes, generation and analytics writes), and run the cap procedure above.
- Never delete currently required menu or nutrition records to make room for optional history.
- Never automatically upgrade to a paid plan.

Verify current free-tier allowances before deployment.

---

## 15. Security

### Secrets

Store secrets in GitHub Actions Secrets. Vercel needs only non-secret configuration.

Potential secrets and where each may live:

| Secret | Where | Notes |
|---|---|---|
| `DATABASE_URL` | GitHub Actions Secrets | Scraper and publisher only |
| `SUPABASE_URL` | GitHub Actions Secrets (not secret itself) | Also needed by Vercel to build public object URLs; it is public |
| `SUPABASE_SERVICE_ROLE_KEY` | GitHub Actions Secrets only | Used by the publisher to write Storage. Never put it in Vercel: public reads need no key |
| `VAPID_PRIVATE_KEY` | GitHub Actions Secrets only | Used by the notification dispatch step; the matching public key ships in `web/` as a build-time constant (favorites and push document, section 16) |
| `GEMINI_API_KEY` | Exactly one of Script Properties or GitHub Secrets at a time | See below |
| `CLASPRC_JSON` | GitHub Actions Secrets (already exists) | Apps Script deploy |

Gemini key during the transition: today it lives only in Apps Script Script Properties (`AGENTS.md`: "the Gemini key lives only in Apps Script Script Properties"). It must live in one place at any moment, not both. It stays in Script Properties until the Chef cutover, then moves to GitHub Secrets and is removed from Script Properties in the same step, with Apps Script Chef generation turned off at the same time. The PR that moves it must also update the Secrets rule in `AGENTS.md`. Rolling back Chef means moving it back the same way. Because Chef is not a critical dependency (section 12), a short gap with no Chef during a move is acceptable.

Use least-privilege credentials where supported.

Do not expose privileged credentials in:

- Frontend JavaScript.
- Public environment variables.
- Git history.
- Workflow logs (including NetNutrition session cookies, section 8.2).
- Workflow artifacts.
- Generated snapshots.
- Error responses.
- Test fixtures.

### Database Security

- Enable row-level security on every table, or disable the Data API for the public schema, and verify with the anon key that nothing is readable.
- Do not expose internal operational tables publicly.
- Restrict database writes to the scraping pipeline.
- Use parameterized queries.
- Validate all external input.
- Use read-only public delivery mechanisms.

### Public API Security

Preserve the existing Vercel proxy input allowlisting (`SHAPES` in `api/read.js`) for every action, including any new one.

The public health endpoint (section 17) may expose only: last successful publish time, current snapshot version, per-date `complete` flags and a schema version. It must not expose error text, run ids, request counts, storage usage, queue state, hostnames or any key. Today's Apps Script `?health=1` output (queue states, fetch counts, per-scope coverage, Chef failure counts and model trail) is richer than this and is not reachable through the proxy (`SHAPES` has no `health`); keep it that way.

Reject unsupported actions and invalid arguments.

Prevent arbitrary requests from generating unbounded cache keys or backend workloads.

### Dependency Security

- Use a lockfile.
- Minimize dependencies.
- Review dependency updates.
- Run automated dependency security checks.
- Document significant security decisions.

---

## 16. Testing Strategy

Preserve the existing test suite and extend it throughout the migration.

### Unit Tests

Cover:

- HTML parsing.
- Nutrition extraction.
- Missing nutrition values.
- Serving-size parsing.
- Ingredient extraction.
- Beef classification.
- Allergen handling.
- Ranking.
- Service-day rollover.
- Content hashing.
- Chef validation.
- Snapshot generation.

### Integration Tests

Cover:

- Session initialization.
- Cookie persistence.
- Menu and course navigation.
- Database transactions.
- Upserts.
- Food version creation.
- Duplicate prevention.
- Concurrent job protection.
- Snapshot publication.
- Failed publication recovery.

### Failure Tests

Simulate:

- HTTP timeouts.
- Expired sessions.
- Malformed HTML.
- Unexpected response structures.
- Rate limiting.
- Missing menus.
- Partial scraping.
- Database unavailability.
- Storage quota exhaustion.
- Gemini quota exhaustion.
- Interrupted execution.

### Regression Tests

Compare the old and new backend outputs for:

- Dining hall counts.
- Menu counts.
- Food item counts.
- Stations and courses.
- Nutrition values.
- Ingredient coverage.
- Allergen labels.
- Dietary traits.
- Ranking results.
- Chef eligibility.
- API response compatibility.

### Product-rule regression tests

Quote the rules in `AGENTS.md` verbatim in test names or assertions, so a change to a rule fails a named test. They run against the v2 output as well as the legacy code during dual-run:

- Net carbs: the label text "Not an FDA label value" is present wherever net carbs are shown (`web/index.html` notes).
- 670 kcal penalty: servings over 670 kcal (one-third of the FDA 2,000 kcal reference, `CONFIG.rank.kcalCap`) rank lower than an otherwise equal serving at or under it.
- Allergen absence reads "None listed by the dining hall"; no item is ever called "allergen-free", "safe" or "free of" anything.
- Beef and unverified ingredients: only `beefStatus === 'clear'` items are eligible for Picks and Chef (`isEligible` in `src/Rank.js`); beef and `unknown` items still appear in the Menu list.
- Chef plate limits equal `CONFIG.chef.plateLimits` (protein: 35 g protein, 670 kcal; lowcarb: 20 g net carbs, 25 g protein; lighter: 450 kcal, 20 g protein; tasty: 20 g protein, 670 kcal, 60 g net carbs) and the Chef help sheet lists the same numbers.
- The contact address shown is vpatel4@oswego.edu.
- Service day rolls over at 3:00 a.m. America/New_York.

### UI Tests

Retain existing accessibility and mobile regression tests.

Verify that no frontend behavior changes unintentionally.

Do not claim successful migration until the relevant tests have actually been executed.

---

## 17. Observability

Each scraping execution should produce structured metrics.

Example:

```json
{
  "runId": "example-run",
  "status": "success",
  "durationMs": 120000,
  "requests": 800,
  "menusDiscovered": 15,
  "menusCompleted": 15,
  "foodItemsDiscovered": 1200,
  "nutritionCacheHits": 900,
  "nutritionCacheMisses": 300,
  "failedRequests": 0,
  "snapshotPublished": true
}
```

The numbers above are illustrative, not measured production statistics.

### Monitor

- Last successful scrape.
- Last successful snapshot publication.
- Daily HTTP request count.
- Scraping duration.
- Menu coverage.
- Nutrition coverage.
- Ingredient coverage.
- Allergen coverage.
- Cache hit rate.
- Database storage usage.
- Snapshot storage usage.
- Snapshot size.
- Gemini request count.
- Gemini failures.
- Workflow compute usage.

Expose a minimal health status, limited to the fields listed under Public API Security (section 15). The detailed metrics above stay in GitHub Actions logs and the `scrape_runs` table, never on a public URL.

Use GitHub Actions logs and existing notification mechanisms initially.

Do not introduce paid monitoring services.

---

## 18. Migration Phases

### Phase 0 - Baseline Metrics and Inventory

Purpose: record how the current system behaves so the new one can be compared against it. This phase is not a go/no-go gate. The decision to migrate rests on engineering quality and resume value (section 1); the quota and six-minute limit are already mitigated.

- [ ] Read AGENTS.md and CLAUDE.md.
- [ ] Read README.md and COMPLIANCE.md.
- [ ] Read historical handoff documentation.
- [ ] Inspect the complete current source repository.
- [ ] Inspect existing architecture decision records (`docs/adr/`).
- [ ] Inspect existing scraping fixtures.
- [ ] Inspect existing GitHub Actions workflows.
- [ ] Identify all Apps Script-specific dependencies, and separate the status path that stays.
- [ ] Measure production scrape runtime (per run and per day).
- [ ] Measure daily URL Fetch counts against `scrapeFetchBudget`.
- [ ] Measure existing data volume.
- [ ] Inspect existing health endpoint metrics.
- [ ] Verify provider free-tier terms and usage policies (verify before implementation).
- [ ] Record the baseline for correctness and performance (section 21 table, "Existing" column).

Deliverable: a verified migration inventory and baseline report.

Do not begin a full rewrite before completing this phase. Its results feed the comparison table; they do not cancel the project.

### Phase 1 - Extract Portable Business Logic

- [ ] Load the existing pure `src/*.js` modules from Node through a typed bridge (section 5.2); do not port them in parallel.
- [ ] Confirm each module runs outside Apps Script with the existing tests.
- [ ] Set up TypeScript under `node:test` (Node 22 type stripping, `tsc --noEmit` in CI).
- [ ] Set up the workspace, Biome, strict `tsconfig`, coverage gate, import-boundary rule, `.env.example` and the fixture-only `npm test` (section 6.2).
- [ ] Preserve existing test behavior.

Deliverable: the existing business logic running under Node.js with one authoritative implementation.

### Phase 2 - Implement Node.js Scraper

- [ ] Write the async NetNutrition client (the existing `NnClient.js` takes a synchronous `httpFn`; keep its fixtures and tests as the contract).
- [ ] Implement cookie management.
- [ ] Port menu and course navigation.
- [ ] Implement Cheerio-based parsing, or keep the existing `Parse.js` regex parsers behind the bridge where fixtures show they are sufficient.
- [ ] Log `(itemOid, normalized name)` pairs from the first run (section 8.6).
- [ ] Add runtime schema validation.
- [ ] Implement request timeouts.
- [ ] Implement conservative rate limiting.
- [ ] Implement retry and session recovery.
- [ ] Validate against saved fixtures.
- [ ] Perform controlled live verification.

Deliverable: standalone Node.js scraper with equivalent source coverage.

### Phase 3 - PostgreSQL Integration

- [ ] Create the Supabase Free project.
- [ ] Configure secure credentials.
- [ ] Design and review the database schema.
- [ ] Implement Drizzle migrations.
- [ ] Add indexes and constraints.
- [ ] Implement transactional writes.
- [ ] Implement upserts.
- [ ] Implement food versioning.
- [ ] Implement storage monitoring.
- [ ] Enable RLS on every table or disable the Data API for the public schema; verify with the anon key.
- [ ] Export and migrate relevant Sheets data (3 days of history exist at most).
- [ ] Verify migrated record counts and integrity.
- [ ] Measure real row sizes and update the storage estimate in section 14.

Deliverable: validated PostgreSQL persistence layer.

### Phase 4 - Incremental Processing

- [ ] Implement menu change detection.
- [ ] Implement content hashing.
- [ ] Port existing label caching.
- [ ] Implement periodic revalidation.
- [ ] Implement affected-menu ranking updates.
- [ ] Implement Chef input hashing.
- [ ] Implement scrape run metrics.
- [ ] Implement concurrency protection.

Deliverable: efficient, repeatable data-processing pipeline.

### Phase 5 - Snapshot Delivery

- [ ] Implement snapshot generation.
- [ ] Preserve the existing frontend data contract.
- [ ] Implement snapshot validation.
- [ ] Configure Supabase Storage.
- [ ] Implement versioned publication.
- [ ] Implement current-version manifest.
- [ ] Implement rollback.
- [ ] Adapt the existing Vercel proxy: `READ_UPSTREAM=gas|v2` routing for `day` and `ingredients`, `status` unchanged (section 5.1).
- [ ] Implement the second copy and proxy fallback (section 11, Resilience).
- [ ] Verify CDN caching.
- [ ] Verify browser caching.

Deliverable: independently available read-only data delivery.

### Phase 6 - Scheduled Execution

- [ ] Configure GitHub Actions secrets.
- [ ] Implement the scraping workflow.
- [ ] Add manual workflow execution.
- [ ] Configure execution timeouts.
- [ ] Configure concurrency controls.
- [ ] Configure failure reporting.
- [ ] Verify paid spending is disabled.
- [ ] Establish the polling schedule from measured runtime.
- [ ] Confirm acceptable-use compliance.

Deliverable: automated scraping without Apps Script triggers.

### Phase 7 - Parallel Validation

- [ ] Keep the existing production backend active and `READ_UPSTREAM=gas`.
- [ ] Run the new backend separately. Chef stays off in v2 (the Gemini key stays in Script Properties); compare Chef logic by replaying recorded model responses through `validateChefOutput`.
- [ ] Avoid unnecessary duplicate load on NetNutrition.
- [ ] Compare old and new datasets.
- [ ] Investigate discrepancies.
- [ ] Verify ingredient and allergen completeness.
- [ ] Verify ranking behavior (the same `Rank.js` code runs on both sides, so differences point at data).
- [ ] Verify Chef behavior on recorded responses.
- [ ] Run the product-rule regression tests (section 16).
- [ ] Verify frontend compatibility.
- [ ] Measure runtime and resource usage.
- [ ] Test failure recovery.
- [ ] Validate zero-cost operation.

Deliverable: documented evidence that the new backend is ready.

### Phase 8 - Production Cutover

Follow section 19 exactly.

- [ ] Meet the cutover criteria.
- [ ] Move the Gemini key and Chef generation (with the `AGENTS.md` update in the same PR).
- [ ] Flip `READ_UPSTREAM=v2`.
- [ ] Verify the live application, all tabs and filters, mobile behavior and data freshness.
- [ ] Monitor the first scheduled executions.
- [ ] Obtain owner approval.

Deliverable: Oswego Dining running on the new architecture.

### Phase 9 - Trim Apps Script to the Status Path

Only after successful production validation and a stability period with no rollback:

- [ ] Disable the Apps Script scraping triggers (`startDailySync`, `firstSync`, `workerKick`, Chef work); keep the 5-minute `worker` trigger for live status.
- [ ] Archive the existing Google Sheets data.
- [ ] Trim `src/` to the status path; move domain modules with their tests to `backend/src/domain/` in the same PR (section 5.2).
- [ ] Replace the Apps Script page host in `doGet` with the redirect stub and retire `src/Index.html` generation and `tests/ui-sync.test.js` (section 5.1). Keep `web/sw.js` VERSION stamping.
- [ ] Keep the existing deployment ID and the `deploy-apps-script` workflow.
- [ ] Update README.md, AGENTS.md, COMPLIANCE.md and architecture documentation.
- [ ] Rename `src/` to `apps-script/`, add `LICENSE` and `SECURITY.md`, and check the README against the 6.2 reader order.
- [ ] Update resume project documentation with verified results.

Do not delete the legacy implementation until rollback is no longer necessary. The Apps Script project is not removed.

---

## 19. Cutover and Rollback

### Dual-run

- Both pipelines scrape independently; Apps Script remains the production source and the page keeps `READ_UPSTREAM=gas`.
- v2 publishes real day files to its own storage; a preview deployment (or a manual query) reads them with `READ_UPSTREAM=v2`.
- Daily comparison job: diff old and new `day` payloads for hall and meal counts, item counts, stations, nutrition values, allergen labels, beef verdicts, ranks and `complete`. Record discrepancies and their causes.
- Keep NetNutrition load modest: v2 runs on the schedule in section 9, not on top of every Apps Script cycle.

### Criteria to cut over

All of these, for at least 14 consecutive service days (adjust after Phase 0):

- Every unexplained discrepancy in the comparison is closed; explained ones are documented.
- v2 `complete` matches the legacy flag for every date, and day files are republished within the same window as today.
- Scrape success rate and freshness equal or better than the baseline; no run lost to Actions limits.
- The product-rule regression tests (section 16) pass on v2 output.
- Storage and Actions usage are inside their limits with margin (70% warning thresholds not crossed).
- Chef replay tests pass, and the key move steps are rehearsed.
- A valid current snapshot and a second copy exist; the fallback path has been tested by blocking the primary.
- The owner has approved.

### Cutover steps

1. Confirm a valid published snapshot and second copy for today and tomorrow.
2. In one PR: move the Gemini key (Script Properties to GitHub Secrets), turn Apps Script Chef off, update `AGENTS.md` Secrets rule.
3. Set `READ_UPSTREAM=v2` in Vercel and redeploy (or promote).
4. Verify the live app and the first scheduled runs.
5. Leave the Apps Script scraper running but unread for the stability period.

### Criteria to roll back

Roll back if any of these happens after cutover:

- A day file is wrong in a way users can see (wrong date, missing hall, wrong allergen or beef data) and cannot be fixed within a service day.
- `complete` stays false past its normal window on consecutive days.
- Supabase, Storage or Actions limits are exhausted or the project is paused and the fallback copy is stale.
- A product-rule regression is found in production.

### Rollback

1. Set `READ_UPSTREAM=gas` and redeploy (or use Vercel's instant rollback to the previous deployment; verify behavior). Apps Script has kept scraping, so its data is current.
2. If Chef was moved, move the Gemini key back to Script Properties, re-enable Apps Script Chef and update `AGENTS.md` in the same PR.
3. Keep v2 running in shadow mode to diagnose.

Never delete the Apps Script scraper, the Sheets data or the deployment during the stability period; rollback depends on them.

---

---

## 20. Acceptance Criteria

The migration is complete only when:

- [ ] `day` and `ingredients` are served from the v2 snapshot store; Apps Script serves only `status` (and the redirect stub).
- [ ] Google Sheets is no longer the primary datastore.
- [ ] PostgreSQL stores and validates structured application data.
- [ ] Scheduled scraping operates successfully.
- [ ] The scrape pipeline no longer runs on Apps Script (so Apps Script URL Fetch and execution limits no longer constrain it).
- [ ] The scrape pipeline stays inside the GitHub Actions free allowance (verify limits).
- [ ] Menu and nutrition history is retained and the storage estimate is confirmed or revised from measurements.
- [ ] The food identity spike has a documented conclusion.
- [ ] Day files stay readable when Supabase is down.
- [ ] Rollback by `READ_UPSTREAM=gas` has been rehearsed.
- [ ] New ADRs are written and superseded ADRs are marked.
- [ ] The application remains functional when scraping fails.
- [ ] The application remains functional when Gemini fails.
- [ ] Incomplete scrapes cannot replace valid snapshots.
- [ ] Existing product behavior is preserved.
- [ ] Existing nutrition and allergen controls are preserved.
- [ ] Existing accessibility controls are preserved.
- [ ] Automated tests pass.
- [ ] No privileged credentials are publicly exposed.
- [ ] Storage usage is monitored.
- [ ] Free-tier usage is monitored.
- [ ] Paid usage is disabled.
- [ ] The owner has approved the production cutover.
- [ ] The infrastructure has no recurring financial cost.

---

## 21. Engineering Success Metrics

Measure the old and new implementations rather than inventing improvements.

| Metric | Existing | New | Improvement |
|---|---|---|---|
| Full scrape duration | Measure | Measure | Calculate |
| Daily HTTP requests | Measure | Measure | Calculate |
| Nutrition cache hit rate | Measure | Measure | Calculate |
| Menu coverage | Measure | Measure | Compare |
| Ingredient coverage | Measure | Measure | Compare |
| Failed scrape rate | Measure | Measure | Compare |
| Daily URL Fetch calls vs the 17,000 budget (existing only) | Measure | n/a | Context only |
| Actions minutes per month (new only) | n/a | Measure | Compare with the allowance |
| Snapshot generation time | Measure | Measure | Calculate |
| Snapshot size | Measure | Measure | Calculate |
| Frontend cold-load latency | Measure | Measure | Calculate |
| Backend storage size | Measure | Measure | Compare |
| Backend code complexity | Assess | Assess | Compare |
| Automated test coverage | Measure | Measure | Compare |
| Monthly infrastructure cost | $0 | $0 target | No increase |

Document these results for future maintenance and portfolio use. A result that is a tie, or worse, is reported as such; the stated benefit of the migration is stack quality, not speed.

---

## 22. Agent Execution Rules

Before making changes:

1. Inspect the complete current repository.
2. Understand existing architecture decisions.
3. Identify reusable implementations.
4. Verify current infrastructure constraints.
5. Present any significant deviations from this plan.
6. Establish measurable migration acceptance criteria.

During implementation:

- Work incrementally.
- Start from an up-to-date main branch.
- Create a dedicated feature branch.
- Never commit directly to main.
- Never merge without owner approval.
- `docs/` is gitignored: use `git add -f` for any new spec, plan or ADR.
- Write regression tests before changing existing behavior.
- Preserve working functionality.
- Prefer small, reviewable commits.
- Avoid unnecessary rewrites.
- Document meaningful architectural decisions.
- Do not introduce paid dependencies.
- Do not fabricate performance benchmarks.
- Do not deploy production changes without approval.
- Do not run `clasp push` or `clasp deploy` as part of this migration unless the owner asks; the Apps Script deployment ID stays the same.
- Keep one source of truth for the Gemini key (section 15).

The existing main branch represents the live application.

The migration must not interrupt production service.

---

## 23. Expected Engineering Benefits

The proposed architecture should provide:

- A conventional Node.js backend runtime.
- Type-safe application logic.
- Maintainable DOM-based HTML parsing.
- Relational database modeling.
- Native ACID transactions.
- Database-enforced data integrity.
- SQL-based historical analysis.
- Incremental data processing.
- Versioned nutrition and ingredient records.
- Idempotent scheduled jobs.
- Fault-tolerant snapshot publication.
- Independent public data delivery.
- Improved operational visibility.
- Reduced dependence on proprietary Apps Script services (not removal: live status stays).
- Retained menu and nutrition history for future search.
- Easier local development and debugging.
- Greater infrastructure portability.

The application should remain simple enough for one developer to maintain.

The goal is not to maximize the number of technologies used, and the migration is not a fix for a broken system. The goal is to replace existing infrastructure limitations with appropriate, measurable engineering improvements while keeping the application free.

---

## 24. Final Architecture Decision

Adopt the following stack, subject to the Phase 0 baseline and free-tier policy verification (neither is a go/no-go on whether to migrate; the reason to migrate is a better conventional stack at $0 and the engineering skill it demonstrates):

**Node.js + TypeScript + PostgreSQL + Drizzle + Supabase Free + GitHub Actions (scrape pipeline) + existing Vercel PWA + existing Apps Script (live status) + Gemini Free API.** Cheerio is used where fixtures show it beats the existing parsers.

Use PostgreSQL as the source of truth and precomputed JSON snapshots as the primary public data delivery mechanism. Keep history indefinitely, within the free storage cap.

Retain existing application logic wherever practical, loaded from the existing files rather than ported in parallel (section 5.2).

If GitHub Actions is unsuitable for the intended scraping workload under its usage policies, stop and evaluate an alternative free execution environment before proceeding.

If any proposed provider requires enabling automatic paid usage, reject that provider and reassess the architecture.

Provider limits and prices in this document are planning assumptions. Verify each before implementation.

The strict zero-cost requirement takes precedence over polling frequency, historical retention, optional AI generation and infrastructure convenience.
