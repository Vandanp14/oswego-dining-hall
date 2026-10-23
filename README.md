# Oswego Dining Hall Food Advisor

I built this app to answer one question while I’m at SUNY Oswego: **what can I eat at this meal that fits my goals?** It works in a phone browser and uses the dining hall menu for the selected hall and meal.

[Open the app](https://oswego-dining.vercel.app) — on iPhone, tap Share → Add to Home Screen to install it like an app. The original [Apps Script link](https://script.google.com/macros/s/AKfycbyc-GS9eQPFQggi072DWR9RyLmHk9aygbjiFAP03PjtFCkYhXYdS8fTil_9OjrQoNWXFw/exec) still works.

## What it does

- **Picks** ranks menu items by protein and net carbs.
- **Chef** suggests a plate made from real menu items. The app calculates its nutrition totals from the menu data.
- **All Foods** shows the full menu, including beef items and items with unchecked ingredients.
- **Priorities** lets me set daily targets. Defaults are 1,400 kcal, 160 g protein, 50 g net carbs, and 62 g fat.

Beef and items with unknown ingredients stay out of Picks and Chef. They still appear in All Foods. Net carbs are total carbs minus fiber when both values are available.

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

## Development

- Requires Node.js 22 for local tests.
- Run `npm test` to run the test suite.
- The backend runs on Google Apps Script, Google Sheets, and Gemini. The front end is one static page, `web/index.html`, with no build step.
- `src/Index.html` is generated from `web/index.html` so the old Apps Script link shows the same UI. Run `npm run sync:gas` after changing the page, then `clasp push` and `clasp deploy -i <deployment id>`.
- Deploy the page with `vercel deploy --prod` (Vercel serves `web/`; see `vercel.json`).
- `npm run preview` builds `tests/ui/preview.html`, the page wired to fixture data, for local checks.
- Store the Gemini key in Apps Script Script Properties as `GEMINI_API_KEY`. Keep it out of source code and browser code.
