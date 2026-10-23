# Oswego Dining Hall Food Advisor

I built this app to answer one question while I’m at SUNY Oswego: **what can I eat at this meal that fits my goals?** It works in a phone browser and uses the dining hall menu for the selected hall and meal.

[Open the app](https://script.google.com/macros/s/AKfycbyc-GS9eQPFQggi072DWR9RyLmHk9aygbjiFAP03PjtFCkYhXYdS8fTil_9OjrQoNWXFw/exec)

## What it does

- **Picks** ranks menu items by protein and net carbs.
- **Chef** suggests a plate made from real menu items. The app calculates its nutrition totals from the menu data.
- **All Foods** shows the full menu, including beef items and items with unchecked ingredients.
- **Priorities** lets me set daily targets. Defaults are 1,400 kcal, 160 g protein, 50 g net carbs, and 62 g fat.

Beef and items with unknown ingredients stay out of Picks and Chef. They still appear in All Foods. Net carbs are total carbs minus fiber when both values are available.

## How it works

The menus come from SUNY Oswego’s NetNutrition site. Apps Script collects menu and nutrition data, saves it in Google Sheets, and serves the phone interface. Gemini helps build Chef suggestions from eligible menu items.

```mermaid
flowchart LR
  NN[NetNutrition] --> GAS[Apps Script scraper]
  GAS --> SHEETS[(Google Sheets)]
  SHEETS --> APP[Phone web app]
  GAS -->|eligible items| GEMINI[Gemini API]
  GEMINI -->|suggestion| GAS
```

The app refreshes menus each day. Its service day changes at 3:00 a.m. Eastern Time. It keeps session state in memory; it does not save app data in the phone’s browser storage.

## Development

- Requires Node.js 22 for local tests.
- Run `npm test` to run the test suite.
- The app itself runs on Google Apps Script, Google Sheets, and Gemini. There are no local runtime dependencies.
- Store the Gemini key in Apps Script Script Properties as `GEMINI_API_KEY`. Keep it out of source code and browser code.

## Project notes

- [`docs/superpowers/specs/2026-10-22-oswego-food-advisor-design.md`](docs/superpowers/specs/2026-10-22-oswego-food-advisor-design.md) — product design and requirements.
- [`oswego_agent_handoff/AGENT_HANDOFF.md`](oswego_agent_handoff/AGENT_HANDOFF.md) — NetNutrition research and original code audit.
- [`docs/HANDOFF_CODEX.md`](docs/HANDOFF_CODEX.md) — project rules and a deployment handoff written before the latest release.
