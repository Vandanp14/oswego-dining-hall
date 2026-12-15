# Oswego Dining v2 - Architecture and Migration Plan

## 1. Objective

Modernize the existing Oswego Dining application by replacing Google Apps Script and Google Sheets with a conventional backend runtime and relational database while preserving the existing frontend, functionality, product decisions and compliance controls.

The migration must solve actual engineering limitations rather than introduce technologies for their own sake.

### Primary objectives

- Eliminate the Google Apps Script 20,000 daily URL Fetch quota.
- Eliminate the six-minute Apps Script execution limit.
- Replace Google Sheets with a transactional relational database.
- Reduce backend complexity caused by Apps Script-specific restrictions.
- Improve scraping reliability, maintainability and observability.
- Enable historical menu and nutrition data analysis.
- Preserve or improve existing frontend performance.
- Improve local development, debugging and automated testing.
- Maintain a strict $0 infrastructure budget.
- Produce a production-quality architecture that demonstrates meaningful software engineering skills.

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
- Verify current provider pricing, free-tier restrictions and acceptable-use policies before implementation.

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
| Scheduled execution | GitHub Actions |
| Snapshot storage | Supabase Storage Free |
| CDN and public delivery | Existing Vercel infrastructure |
| AI meal generation | Gemini Free API |
| Automated testing | Existing node:test framework |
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

The primary migration targets are the Apps Script runtime and spreadsheet storage layer.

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
```

### Architectural principles

1. Data collection and public data delivery must be independent.
2. The database is the source of truth.
3. Public requests should not initiate scraping.
4. Public requests should not initiate Gemini generation.
5. The frontend should primarily consume precomputed JSON snapshots.
6. Scraping failures must not take the frontend offline.
7. Database credentials must never be exposed to the frontend.
8. Every operation must be repeatable without introducing duplicate records.
9. Preserve the last successfully published snapshot.
10. Maintain a single-writer architecture unless additional writers become necessary.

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
│   │   ├── domain/
│   │   │   ├── ranking.ts
│   │   │   ├── beef.ts
│   │   │   ├── allergens.ts
│   │   │   ├── nutrition.ts
│   │   │   └── service-day.ts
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
├── src/                     # Legacy Apps Script during migration
├── AGENTS.md
├── COMPLIANCE.md
├── README.md
└── vercel.json
```

Retain the legacy Apps Script implementation until the replacement backend has been validated and approved.

---

## 7. Database Design

Use PostgreSQL with explicit schemas, foreign keys, unique constraints, indexes and transactions.

Do not directly reproduce the spreadsheet structure without evaluating its normalization and access patterns.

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
- first_seen_at
- last_seen_at
- created_at
- updated_at

Do not assume NetNutrition detail IDs are permanent global food identifiers.

Investigate their stability across meals, dining halls, service dates and academic terms before defining uniqueness constraints.

### 7.4 Food Versions

`food_versions`

- id
- food_item_id
- serving_size
- calories
- protein
- total_carbohydrates
- dietary_fiber
- total_fat
- total_sugars
- sodium
- ingredients
- beef_status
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

Preserve all source-reported traits, including unfamiliar ones.

Do not infer that an item is allergen-free from the absence of an allergen icon.

### 7.7 Chef Plates

`chef_plates`

- id
- menu_id
- plate_type
- generated_at
- model
- input_hash
- validation_status
- generation_status

`chef_plate_items`

- id
- chef_plate_id
- menu_item_id
- servings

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
- Avoid logging sensitive session values.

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

### 8.6 Rate Limiting

Removing the Apps Script URL Fetch quota does not justify excessive requests to NetNutrition.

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

Use GitHub Actions scheduled workflows, subject to confirmation that the intended data collection and publication workload complies with GitHub's acceptable-use policies.

### Initial schedule

- Full daily synchronization near 4:00 AM Eastern.
- Incremental refresh approximately every two hours during relevant dining hours.
- Reduced or suspended polling when dining halls are closed.
- Manual execution through workflow_dispatch.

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

Public repository schedules may also be disabled after extended repository inactivity.

Document a manual recovery procedure.

### Compute budget

For a private GitHub Free repository, plan around the available monthly compute allowance.

Example:

| Polling interval | Runtime | Monthly minutes |
|---|---:|---:|
| Every 2 hours | 2 minutes | 720 |
| Every 2 hours | 5 minutes | 1,800 |
| Every 2 hours | 10 minutes | 3,600 |
| Every 4 hours | 10 minutes | 1,800 |
| Once daily | 10 minutes | 300 |

These estimates assume a 30-day month and exclude CI, setup overhead and retries.

Measure actual runtime before selecting the final schedule.

If using a public repository, confirm that the workload remains appropriate for free standard runners.

Do not make the repository public solely to bypass resource restrictions.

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

Generate versioned JSON files containing:

- Service date.
- Generation timestamp.
- Data freshness information.
- Dining halls.
- Meals.
- Stations.
- Food items.
- Nutrition information.
- Allergen and dietary traits.
- Rankings.
- Validated Chef recommendations.
- Coverage and completeness metadata.

Ingredient information may remain in separate files if doing so preserves the existing API behavior and reduces payload size.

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

Adapt the Vercel proxy to retrieve precomputed data rather than requiring Apps Script to build responses.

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

### Generation optimization

Calculate an input hash from the eligible menu items and relevant configuration.

If the input has not changed, reuse the existing valid Chef recommendations.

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

Do not introduce user accounts, food consumption tracking or server-side personal profiles.

Do not remove beef-containing foods from the full Menu view.

Do not present foods as allergen-free or safe based on incomplete source information.

The newer README, AGENTS.md and COMPLIANCE.md take precedence over outdated prototype product requirements in AGENT_HANDOFF.md.

If documentation conflicts with the actual implementation, investigate and document the discrepancy before making changes.

---

## 14. Free-Tier Resource Management

### Supabase PostgreSQL

Planning assumption: approximately 500 MB of database storage on the free plan.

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
| Unique food versions | Retain while within storage budget |
| Historical menu associations | Initially 180 days |
| Detailed scrape logs | 30 days |
| Aggregated scrape metrics | 12 months |
| Published snapshots | Last 7 days and last valid version |
| Raw HTML | Selected debugging fixtures only |
| Failed job artifacts | 7 days |

These are initial engineering defaults, not fixed product requirements.

Adjust them based on measured storage growth.

### Resource thresholds

- At 70% usage: emit a warning.
- At 85% usage: review retention and cleanup.
- At 95% usage: suspend nonessential historical writes or generation.
- Never delete currently required menu or nutrition records to make room for optional history.
- Never automatically upgrade to a paid plan.

Verify current free-tier allowances before deployment.

---

## 15. Security

### Secrets

Store secrets in GitHub Actions Secrets and appropriate Vercel server-side environment variables.

Potential secrets include:

- DATABASE_URL
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- GEMINI_API_KEY

Use least-privilege credentials where supported.

Do not expose privileged credentials in:

- Frontend JavaScript.
- Public environment variables.
- Git history.
- Workflow logs.
- Generated snapshots.
- Error responses.
- Test fixtures.

### Database Security

- Enable appropriate row-level security policies.
- Do not expose internal operational tables publicly.
- Restrict database writes to the scraping pipeline.
- Use parameterized queries.
- Validate all external input.
- Use read-only public delivery mechanisms.

### Public API Security

Preserve the existing Vercel proxy input allowlisting.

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

Expose a minimal health status without exposing sensitive operational information.

Use GitHub Actions logs and existing notification mechanisms initially.

Do not introduce paid monitoring services.

---

## 18. Migration Phases

### Phase 0 - Repository and Production Audit

- [ ] Read AGENTS.md and CLAUDE.md.
- [ ] Read README.md and COMPLIANCE.md.
- [ ] Read historical handoff documentation.
- [ ] Inspect the complete current source repository.
- [ ] Inspect existing architecture decision records.
- [ ] Inspect existing scraping fixtures.
- [ ] Inspect existing GitHub Actions workflows.
- [ ] Identify all Apps Script-specific dependencies.
- [ ] Measure actual production scraping runtime.
- [ ] Measure actual daily request counts.
- [ ] Measure existing data volume.
- [ ] Inspect existing health endpoint metrics.
- [ ] Verify provider free-tier terms and usage policies.
- [ ] Establish a baseline for correctness and performance.

Deliverable: a verified migration inventory and baseline report.

Do not begin a full rewrite before completing this phase.

### Phase 1 - Extract Portable Business Logic

- [ ] Separate ranking logic from Apps Script services.
- [ ] Separate nutrition parsing.
- [ ] Separate beef classification.
- [ ] Separate allergen handling.
- [ ] Separate Chef validation.
- [ ] Separate service-day calculations.
- [ ] Introduce TypeScript types.
- [ ] Preserve existing test behavior.

Deliverable: portable, tested business logic running under Node.js.

### Phase 2 - Implement Node.js Scraper

- [ ] Port the existing NetNutrition HTTP client.
- [ ] Implement cookie management.
- [ ] Port menu and course navigation.
- [ ] Implement Cheerio-based parsing.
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
- [ ] Export and migrate relevant Sheets data.
- [ ] Verify migrated record counts and integrity.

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
- [ ] Adapt the existing Vercel proxy.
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

- [ ] Keep the existing production backend active.
- [ ] Run the new backend separately.
- [ ] Avoid unnecessary duplicate load on NetNutrition.
- [ ] Compare old and new datasets.
- [ ] Investigate discrepancies.
- [ ] Verify ingredient and allergen completeness.
- [ ] Verify ranking behavior.
- [ ] Verify Chef behavior.
- [ ] Verify frontend compatibility.
- [ ] Measure runtime and resource usage.
- [ ] Test failure recovery.
- [ ] Validate zero-cost operation.

Deliverable: documented evidence that the new backend is ready.

### Phase 8 - Production Cutover

- [ ] Create a rollback plan.
- [ ] Confirm a valid production snapshot exists.
- [ ] Switch the Vercel proxy to the new backend.
- [ ] Verify the live application.
- [ ] Verify all tabs and filters.
- [ ] Verify mobile behavior.
- [ ] Verify data freshness.
- [ ] Monitor initial scheduled executions.
- [ ] Obtain owner approval.

Deliverable: Oswego Dining running on the new architecture.

### Phase 9 - Legacy Retirement

Only after successful production validation:

- [ ] Disable legacy Apps Script triggers.
- [ ] Archive the existing Google Sheets data.
- [ ] Remove obsolete deployment workflows.
- [ ] Remove Apps Script-specific compatibility code.
- [ ] Remove generated duplicate frontend files if no longer required.
- [ ] Update README.md.
- [ ] Update AGENTS.md.
- [ ] Update COMPLIANCE.md.
- [ ] Update architecture documentation.
- [ ] Update resume project documentation with verified results.

Do not delete the legacy implementation until rollback is no longer necessary.

---

## 19. Acceptance Criteria

The migration is complete only when:

- [ ] The application operates without Google Apps Script as its primary backend.
- [ ] Google Sheets is no longer the primary datastore.
- [ ] PostgreSQL stores and validates structured application data.
- [ ] Scheduled scraping operates successfully.
- [ ] The scraper is no longer subject to Apps Script URL Fetch or execution quotas.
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

## 20. Engineering Success Metrics

Measure the old and new implementations rather than inventing improvements.

| Metric | Existing | New | Improvement |
|---|---|---|---|
| Full scrape duration | Measure | Measure | Calculate |
| Daily HTTP requests | Measure | Measure | Calculate |
| Nutrition cache hit rate | Measure | Measure | Calculate |
| Menu coverage | Measure | Measure | Compare |
| Ingredient coverage | Measure | Measure | Compare |
| Failed scrape rate | Measure | Measure | Compare |
| Snapshot generation time | Measure | Measure | Calculate |
| Snapshot size | Measure | Measure | Calculate |
| Frontend cold-load latency | Measure | Measure | Calculate |
| Backend storage size | Measure | Measure | Compare |
| Backend code complexity | Assess | Assess | Compare |
| Automated test coverage | Measure | Measure | Compare |
| Monthly infrastructure cost | $0 | $0 target | No increase |

Document these results for future maintenance and portfolio use.

---

## 21. Agent Execution Rules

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
- Write regression tests before changing existing behavior.
- Preserve working functionality.
- Prefer small, reviewable commits.
- Avoid unnecessary rewrites.
- Document meaningful architectural decisions.
- Do not introduce paid dependencies.
- Do not fabricate performance benchmarks.
- Do not deploy production changes without approval.

The existing main branch represents the live application.

The migration must not interrupt production service.

---

## 22. Expected Engineering Benefits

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
- Reduced dependence on proprietary Apps Script services.
- Easier local development and debugging.
- Greater infrastructure portability.

The application should remain simple enough for one developer to maintain.

The goal is not to maximize the number of technologies used. The goal is to replace existing infrastructure limitations with appropriate, measurable engineering improvements while keeping the application free.

---

## 23. Final Architecture Decision

Adopt the following stack, subject to the initial repository audit and free-tier policy verification:

**Node.js + TypeScript + Cheerio + PostgreSQL + Drizzle + Supabase Free + GitHub Actions + existing Vercel PWA + Gemini Free API.**

Use PostgreSQL as the source of truth and precomputed JSON snapshots as the primary public data delivery mechanism.

Retain existing application logic wherever practical.

If GitHub Actions is unsuitable for the intended scraping workload under its usage policies, stop and evaluate an alternative free execution environment before proceeding.

If any proposed provider requires enabling automatic paid usage, reject that provider and reassess the architecture.

The strict zero-cost requirement takes precedence over polling frequency, historical retention, optional AI generation and infrastructure convenience.
