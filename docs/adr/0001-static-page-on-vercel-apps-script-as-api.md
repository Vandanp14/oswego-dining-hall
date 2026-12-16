# 0001. Serve the page from Vercel and use Apps Script only as a JSON API

- Status: Accepted
- Date: 2026-10-23
- Deciders: Vandan (owner)

## Context

The app started as an Apps Script web app: `doGet` rendered `Index.html` through HtmlService. Pages served from script.google.com always carry Google's "This application was created by a Google Apps Script user" banner, which can't be removed, and they render inside a sandboxed iframe. The backend (scraper, Sheets storage, ranking, Gemini) has to stay on Apps Script because it's free and already authorized for Sheets and UrlFetch.

Options considered: keep HtmlService and live with the banner; move the whole backend to another host; or host only the static page elsewhere and call Apps Script as an API.

## Decision

We will serve `web/index.html` as a static site on Vercel and have it call the Apps Script `/exec` endpoint as a JSON API: `GET ?action=` for reads, and `POST` with a `text/plain` JSON body for writes, to avoid a CORS preflight. `src/Index.html` is generated from `web/index.html` so the old `/exec` page keeps working.

## Consequences

- There's no banner, and the page gets a real origin, home-screen install and a CDN.
- There are two deploy targets (Vercel and Apps Script) and a generated file that must stay in sync. `tests/ui-sync.test.js` enforces this.
- This later made the CDN cache possible ([0004](0004-vercel-cdn-in-front-of-apps-script.md)), because Vercel can now sit in front of the backend.
