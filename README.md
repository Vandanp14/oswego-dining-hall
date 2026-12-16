# Oswego Dining Hall Food Advisor

I built this app to answer one question while I’m at SUNY Oswego: **what at this meal gives the most protein for the calories?** It works in a phone browser and uses the dining hall menu for the selected hall and meal.

[Open the app](https://oswego-dining.vercel.app) — on iPhone, tap Share → Add to Home Screen to install it like an app. The original [Apps Script link](https://script.google.com/macros/s/AKfycbyc-GS9eQPFQggi072DWR9RyLmHk9aygbjiFAP03PjtFCkYhXYdS8fTil_9OjrQoNWXFw/exec) still works.

## What it does

- **Menu** shows everything served, by station, with each item's nutrition label, allergens and ingredients.
- **Picks** ranks items by protein per calorie; lower net carbs rank higher. There are no personal targets.
- **Chef** suggests four plates made from real menu items. The app calculates their nutrition totals from the menu data.
- **My Plate** totals a meal from the foods you pick, at 0.5 to 5 servings each. Totals are estimates from the listed servings, and missing values are labeled rather than counted as zero. The plate is temporary: it stays in that browser tab, resets at the next 3 a.m. Eastern service-day change, and is never sent anywhere. Print / Save PDF uses your browser's print window, so the steps for saving a PDF depend on the browser.
- **Filters** hide items that list a chosen allergen (or lack allergen or ingredient info) and can show only items marked Vegan, Vegetarian, Halal, Heart Healthy or Gluten Free Friendly. They're saved on the phone only.
- **About** carries the disclaimers (unofficial, data source, cross-contact, not medical advice, AI, privacy, accessibility) and a way to report a problem by email.

Beef and items with unknown ingredients stay out of Picks and Chef. They still appear in Menu. Net carbs are total carbs minus fiber when both values are available.

## Compliance

The app is built to pass a review by SUNY Oswego Dining Services for ADA (WCAG 2.1 AA), FDA labeling, USDA nutrition guidance and safe allergen practice:

- Allergens are shown as NetNutrition lists them, with a cross-contact warning and an opt-in filter that also hides items with incomplete info.
- The full nutrition label is shown as published, with the FDA calorie statement.
- There are no personal targets.
- Disclaimers and an accessibility statement are in the app.

[COMPLIANCE.md](COMPLIANCE.md) lists every control, where it lives in the code, how it was checked, and the open items.

## How it works

The menus come from SUNY Oswego’s NetNutrition site. Apps Script collects menu and nutrition data, saves it in Google Sheets, and answers the phone page’s JSON requests. The page itself is a static site on Vercel, so it opens without Google’s Apps Script banner and can be added to the iPhone home screen as an app. Gemini helps build Chef suggestions from eligible menu items.

```mermaid
flowchart LR
  NN[NetNutrition] --> GAS[Apps Script scraper]
  GAS --> SHEETS[(Google Sheets)]
  SHEETS --> GAS
  APP[Phone page on Vercel] -->|JSON API| GAS
  GAS -->|eligible items| GEMINI[Gemini API]
  GEMINI -->|suggestion| GAS
```

The app refreshes menus each day. Its service day changes at 3:00 a.m. Eastern Time. The phone keeps today’s last menu in browser storage so the app opens instantly, then refreshes it in the background.

## Project layout

| Path | What it is |
|---|---|
| `web/` | The phone app Vercel serves: `index.html` (one static page, no build step), `manifest.webmanifest`, `icons/` |
| `src/` | Apps Script backend (scraper, ranking, Chef, JSON API in `Api.js`) pushed with clasp |
| `src/Index.html` | **Generated** from `web/index.html` by `npm run sync:gas` so the old Apps Script link shows the same UI. Don’t edit it by hand. |
| `scripts/` | `sync-gas-ui.js` (generates `src/Index.html`), `make-icons.py` (app icons) |
| `tests/` | `node:test` suite; `tests/ui/build-preview.js` builds a local preview with fixture data |
| `vercel.json`, `.vercelignore` | Vercel serves only `web/` |

## Branches and deployment

**`main` is the live app.** Never commit to it directly. Work on a branch, open a pull request, and merge when tests pass:

```bash
git checkout main && git pull
git checkout -b feat/short-name        # or fix/…, docs/…
# …change, then:
npm test && npm run sync:gas
git push -u origin feat/short-name     # open a PR into main
```

Merging into `main` deploys:

- **Vercel** builds `web/` and updates https://oswego-dining.vercel.app automatically. Other branches get preview URLs.
- **Apps Script** is pushed and the existing web-app deployment updated by `.github/workflows/deploy-apps-script.yml` when `src/` changes. It needs the `CLASPRC_JSON` repository secret; without it the job skips with a notice and you deploy by hand:
  ```bash
  npm run sync:gas && clasp push -f
  clasp deploy -i AKfycbyc-GS9eQPFQggi072DWR9RyLmHk9aygbjiFAP03PjtFCkYhXYdS8fTil_9OjrQoNWXFw
  ```
  Always update that deployment id. A new deployment would change the backend URL the page calls.

Pull requests run `npm test` in GitHub Actions (`.github/workflows/ci.yml`).

## Local development

- Requires Node.js 22. Run `npm test` for the suite.
- After changing `web/index.html`, run `npm run sync:gas`; a test fails if `src/Index.html` is out of date.
- `npm run preview` builds `tests/ui/preview.html`, the page wired to fixture data. Serve the repo root (for example `python3 -m http.server`) and open it at phone width.
- The page talks to Apps Script through the `<script id="net">` block in `web/index.html`: `google.script.run` when served by Apps Script, `fetch` to the `/exec` JSON API on Vercel (`GET ?action=` reads only; the app has no write actions).
- Store the Gemini key in Apps Script Script Properties as `GEMINI_API_KEY`. Keep it out of source code and browser code.
- Agent instructions live in `AGENTS.md` (and `CLAUDE.md` for Claude Code).

## Design decisions

Architecture decision records are in [`docs/adr/`](docs/adr/). The v2 plan and its order of work are in [`docs/superpowers/specs/`](docs/superpowers/specs/).

## License

MIT. See [LICENSE](LICENSE). Third-party icons and code are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Security reports: see [SECURITY.md](SECURITY.md).
