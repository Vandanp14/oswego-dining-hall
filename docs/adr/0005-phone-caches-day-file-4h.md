# 0005. Phones keep the day file for 4 hours or until the 3 a.m. rollover

- Status: Proposed
- Date: 2026-10-23
- Deciders: Vandan (owner)

## Context

At an estimated 1,000 students × 15 opens/day × ~3 requests, the CDN alone would see ~1.3M edge requests a month. That's over Vercel Hobby's 1M limit, which is shared with the owner's other projects, and Hobby pauses projects when it's exceeded. Most opens are repeat looks at the same meal. NetNutrition menus rarely change after they're published. The owner also asked whether caching would burden phones: it uses under 1 MB of storage, fewer radio wake-ups, and nothing in the background.

Options considered for freshness: 15 minutes (~200–300k requests/month), 4 hours (~75–100k), or the whole service day. The owner chose 4 hours over 15 minutes because menus rarely change. Even a mid-day change can wait.

## Decision

We will store the service day's file on the phone and use it without network for 4 hours after it was fetched, never past the 3:00 a.m. America/New_York rollover. After 4 hours we show the saved copy and refresh in the background. A versioned service worker serves the app shell from cache, checks for a new version in the background, and switches to it on the next open.

## Consequences

- Opens after the first of the day are instant and work offline. Requests drop to ~4–5 per student per day: 2–3 data fetches plus 1–2 shell update checks, which only happen at data-fetch time. That's ~12–15% of the Hobby budget at 1,000 users.
- An incomplete file (e.g. Chef not planned yet) is refreshed at most every 15 minutes instead of trusted for 4 hours.
- A mid-meal menu edit can take up to 4 hours to appear.
- A deploy reaches each phone one open late. Service-worker versioning becomes part of every release.
- Caching bugs are now a correctness risk: showing yesterday's menu after rollover is an explicit anti-goal and needs tests.
