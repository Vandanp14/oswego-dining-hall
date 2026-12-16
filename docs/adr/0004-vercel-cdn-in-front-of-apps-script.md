# 0004. Put a cached Vercel Function in front of Apps Script reads

- Status: Proposed
- Date: 2026-10-23
- Deciders: Vandan (owner)

## Context

Every open of the Vercel page calls Apps Script directly. Apps Script handles about 30 executions at once, and a cache miss falls back to a ~10 s Sheets read. A dinner-rush crowd would queue and error, and simultaneous misses would stampede the slow read. Once goals are shared ([0003](0003-shared-defaults-no-per-user-state.md)), every read response is identical for all users, so it's cacheable.

Options considered:
1. **Commit a menu JSON to GitHub from Apps Script** and let Vercel redeploy. This needs a GitHub token in Apps Script, puts data commits on `main` (the deployment branch), and adds a deploy per scrape.
2. **Upload the JSON to Vercel Blob from Apps Script.** This needs a write token in Apps Script and another storage product.
3. **A small Vercel Function that proxies allowlisted reads and sets CDN cache headers.** No new storage, and no secrets.

## Decision

We will add a Node Vercel Function in `/api` that forwards only the `day` and `ingredients` read actions to the existing `/exec` URL. Successful responses are cached at the CDN with `s-maxage=300, stale-while-revalidate`. Error responses are not cached.

## Consequences

- Apps Script sees about one request per URL every 5 minutes, whatever the traffic. Students are served stale copies while the CDN refreshes, so nobody waits on Apps Script.
- Menus can be up to ~5 minutes stale after a scrape lands.
- CDN hits still count as Vercel edge requests (account-wide 1M/month on Hobby). That's why the phone also caches ([0005](0005-phone-caches-day-file-4h.md)).
- `.vercelignore` must ship `api/`. The proxy must never forward write actions.
