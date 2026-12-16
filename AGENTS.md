# Agent instructions — Oswego Dining

## Branch rule (read first)

**`main` is the live deployment.** Every merge into `main` ships to users: Vercel redeploys https://oswego-dining.vercel.app and, when `src/` changes, GitHub Actions pushes and redeploys Apps Script.

- Never commit, push, or force-push to `main` directly.
- Start every task on a new branch from an up-to-date `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`.
- Push the branch and open a pull request into `main`. Merge only when `npm test` passes and the person you're working for has approved the merge.
- Don't run `vercel deploy --prod`, `clasp push`, or `clasp deploy` from a branch unless asked. Those change the live app outside the PR flow.

## v2 work

All v2 work (migration, UI redesign, favorites, sign-in, community) follows `docs/superpowers/specs/2026-12-16-v2-roadmap.md`. Read it first and follow its binding protocol: it lists the steps in order, their status, a card per step (what to read, what to produce, the exit check) and the plan-approval gate. Update its row in the same PR. `docs/` is gitignored except `docs/adr/`, `docs/architecture.md`, `docs/database.md` and `docs/operations.md`. Add every new file under `docs/superpowers/` (plans, specs, reports, mockups) with `git add -f`. Stage files by explicit path; never run `git add -A` or `git add .`.

## What this is

A phone web app that shows SUNY Oswego dining-hall menus with nutrition and allergens, and ranks items by protein per calorie.

- `web/index.html`: the whole front end (static, no build). Served by Vercel.
- `src/*.js`: Google Apps Script backend (NetNutrition scraper, Sheets storage, ranking, Gemini "Chef"). `src/Api.js` holds the read-only JSON API: `GET /exec?action=day|ingredients|start|bootstrap|meal&args=[…]`. The page uses only `day` (every hall and meal for one service date) and `ingredients`, through `api/read.js`, a Vercel Function that CDN-caches them. Everyone gets the same ranking; there are no per-user settings and no write actions. "Report a problem" opens an email (mailto). A contact form that emails through Apps Script is parked on branch `feat/contact-form`; it needs the `script.send_mail` scope, so the owner must re-authorize the script before it ships. Responses are `{ok:true,data}` or `{ok:false,error}`.
- `web/sw.js`: service worker for the app shell. `npm run sync:gas` stamps its `VERSION`; commit it with `web/index.html`.
- `src/Index.html` is **generated** from `web/index.html` by `npm run sync:gas`. Never edit it by hand. `tests/ui-sync.test.js` fails if it drifts.

## Working rules

- Run `npm test` (Node 22, `node:test`) before every commit. Add or adjust tests with behavior changes. Write the failing test first.
- After any change to `web/index.html`, run `npm run sync:gas` and commit both files.
- Check UI changes with `npm run preview`: it builds `tests/ui/preview.html` with fixture data. Serve the repo root and view it at 390×844 and 320×568.
- Secrets: the Gemini key lives only in Apps Script Script Properties (`GEMINI_API_KEY`). Never put keys or Script Properties in responses, `web/`, or the repo.
- Apps Script deploys must update the existing deployment: `clasp deploy -i AKfycbyc-GS9eQPFQggi072DWR9RyLmHk9aygbjiFAP03PjtFCkYhXYdS8fTil_9OjrQoNWXFw`. Never create a new deployment, because the page calls that URL.
- Before a manual `clasp push`, confirm the remote script matches `main`. Clone it to a temp dir and diff `src/`, because push overwrites the remote.

## UI standard

Light-only, iOS-native look. Don't reintroduce the old dark green "Vandan UI" theme.

- Tokens (in `web/index.html` `:root`): bg `#F2F2F7`, cards `#FFFFFF`, text `#111114`, muted `#6B6B73`, separators `#D1D1D6` (0.5px), accent teal `#087A75`, accent-soft `#E0F3F1`, accent-strong `#076D68`, beef warning `#D70015` on `#FFE5E7`.
- System font stack and `tabular-nums` for numbers. Large titles with a frosted compact bar on scroll. Inset grouped lists. Frosted tab bar, floating on phones, with My Plate's summary joined to it once a plate has food. Food details open in a bottom sheet.
- Text contrast must be at least 4.5:1, tap targets at least 44px. Honour `prefers-reduced-motion`. Frosted blur is only for one top bar and one bottom bar. Content stays solid, and bars must stay legible without blur (Safari has no `prefers-reduced-transparency`). No gradients or emoji.

## Product rules (from the owner)

- Beef and unverified-ingredient items stay out of Picks and Chef but remain visible in the Menu tab.
- No personal daily targets anywhere. Picks ranks by protein per calorie; lower net carbs rank higher; servings over 670 kcal (one-third of the FDA 2,000 kcal reference) rank lower. Chef plate limits are fixed in `CONFIG.chef.plateLimits` and listed in the Chef help sheet. Net carbs = total carbs − fiber, labeled "Not an FDA label value".
- Allergens come from NetNutrition's item icons (`src/Allergen.js`). Show them as the dining hall names them. Never call an item "allergen-free", "safe" or "free of" anything; absence reads "None listed by the dining hall". The allergen filter (saved on the phone) hides items that list a selected allergen, have no allergen info, have no ingredient list, or whose ingredients mention it. Tree Nuts also hides coconut. Pork and Beef are hide switches under a separate "Meats" heading (not FDA allergens; never call them official). Preferences (Gluten Free Friendly, Halal, Heart Healthy, Vegan, Vegetarian) show only items the dining hall marks with every selected one. Icons come from Lucide/Tabler plus four drawn in the same style; keep `THIRD_PARTY_NOTICES.md` current.
- Keep the disclaimers, first-visit notice, About sheet and accessibility statement (WCAG 2.1 AA) current. Contact address shown: vpatel4@oswego.edu.
- Service day rolls over at 3:00 a.m. America/New_York.
