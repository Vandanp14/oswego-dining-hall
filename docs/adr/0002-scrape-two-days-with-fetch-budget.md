# 0002. Scrape only today and tomorrow, and cap daily UrlFetch use

- Status: Accepted
- Date: 2026-10-23
- Deciders: Vandan (owner)

## Context

Chef "redo" started failing with `Service invoked too many times for one day: urlfetch.` The scraper was looking about 9 days ahead and re-fetching every nutrition label daily. That used up the ~20,000/day UrlFetch quota, which Gemini calls also need. Students only ever look at today and tomorrow. Separately, a redo took ~20 s because it read the full MenuData sheet twice (~10 s per read). Gemini itself took ~1.3 s.

Options considered: request a higher quota (not available on a free account); cache labels across days; or shrink the scrape window and add a hard budget.

## Decision

We will scrape only two service days (`CONFIG.syncDays = 2`), prune stored data to the past 3 days through tomorrow, count fetches per day (`FETCH_DAY`/`FETCH_COUNT`), and pause scraping at `CONFIG.scrapeFetchBudget = 17000`. That keeps ~3,000 fetches of headroom for Chef. Redo reads MenuData once instead of twice (PRs #2–#5).

## Consequences

- Quota use is bounded and predictable. Chef always has headroom.
- Menus more than a day ahead aren't available.
- On a busy day, scraping can pause before finishing and resume the next day. `?health=1` shows the fetch count.
- Showed that per-user features (redo) compete with the scraper for one shared quota. This led to [0003](0003-shared-defaults-no-per-user-state.md).
