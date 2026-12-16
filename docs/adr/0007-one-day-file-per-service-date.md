# 0007. Ship one file per service date, not one per meal

- Status: Proposed
- Date: 2026-10-23
- Deciders: Vandan (owner)

## Context

Today the page fetches `start` and then one payload per hall × meal as the student moves around. Each switch can cost a request, which fights the request budget in [0005](0005-phone-caches-day-file-4h.md). The next planned features, cross-hall search and hall compare, need every hall and meal of the day at once.

Options considered: keep per-meal payloads and cache each one; one file for today plus tomorrow; or one file per service date.

## Decision

We will add an Apps Script read action `day` that returns the boot fields plus every hall × meal payload for one service date, in the existing compact `mealPayload_` shape. It's assembled from already-warm CacheService entries. Tomorrow is fetched only when the student looks at it. Ingredients stay a separate per-meal read, fetched when an item sheet opens.

## Consequences

- One download covers the day. Tab, hall and meal switches need no network.
- Search and hall compare can run on the phone with no server work.
- The first download is bigger than a single meal. It's still small (an estimated tens of KB compressed); measure it during the build.
- Ingredients cost a request on first open of an item sheet. That's acceptable because few items get opened.
