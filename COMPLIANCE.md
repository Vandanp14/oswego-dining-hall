# Compliance reference

What Oswego Dining does for accessibility (ADA), food labeling (FDA), nutrition guidance (USDA) and safe allergen practice. It also notes where each control lives in the code and how it was checked. This is for SUNY Oswego Dining Services reviewers and for anyone changing the app.

Oswego Dining is an independent student project. It is not operated or endorsed by SUNY Oswego or Auxiliary Services. This document describes what the software does; it is not legal advice.

- **Status as of:** 2026-10-28 (PR #16, Apps Script deployment @25)
- **Live app:** https://oswego-dining.vercel.app
- **Contact:** vpatel4@oswego.edu

## Summary

| Area | Status | Open items |
|---|---|---|
| Safe allergen practices | Done | Allergen icons appear after the next menu scrape (see [Open items](#open-items)) |
| FDA labeling accuracy | Done | None |
| USDA / nutrition guidance | Done | None |
| ADA / WCAG 2.1 AA | Done (automated + manual keyboard and zoom checks) | VoiceOver screen-reader pass on iPhone |
| Disclaimers and transparency | Done | Contact form parked; email link in place |

## Data source

All menu, nutrition, ingredient and allergen data comes from SUNY Oswego Dining's NetNutrition site (https://netnutrition.cbord.com/nn-prod/oswego). The app shows it as published. Apps Script reads NetNutrition, stores the data in Google Sheets, and serves a daily file to the phone page. The service day rolls over at 3:00 a.m. America/New_York.

The app adds exactly one calculated value, **net carbs** (total carbohydrate − dietary fiber), and labels it "Not an FDA label value."

## Safe allergen practices

| Control | Behavior | Where |
|---|---|---|
| Source of allergens | NetNutrition's own allergen icons on each item, captured during the menu scrape | `src/Parse.js` (`parseItems` → `traits`), `src/Allergen.js` (`splitTraits`) |
| Naming | Shown exactly as the dining hall names them (Milk, Eggs, Wheat, Soy, Tree Nuts, Peanut, Fish, Sesame, Coconut, …). Unknown icon titles are kept, never dropped | `src/Allergen.js` |
| No safety claims | The app never calls an item "allergen-free", "safe" or "free of" anything. No icons reads "None listed by the dining hall"; no data reads "Not available" | `web/index.html` (`allergenGroup`); guarded by `tests/page.test.js` |
| Cross-contact warning | Every allergen surface says recipes and suppliers change, shared equipment means cross-contact is possible, and to talk to dining staff or the campus dietitian | food sheet, filter sheet, filter banners, About |
| Labels always visible | Allergen labels on every item in Menu, Picks and Chef lists; full list in the food sheet | `web/index.html` (`algChips`, `allergenGroup`) |
| Opt-in filter | Filters sheet, "Hide items that list…" switches for the FDA major nine plus coconut, matching NetNutrition's list: Milk, Eggs, Fish, Shellfish (NetNutrition's "Crustaceans"), Tree Nuts, Peanuts, Wheat, Soy, Sesame, Coconut. A separate **Meats** heading adds Pork (NetNutrition lists it) and Beef (app rule, using the beef check). These two are not FDA major allergens and are never labeled as such. Saved on the phone only | `src/Allergen.js` (`ALLERGEN_SWITCHES`), `web/index.html` (`<script id="allergens">`) |
| Preferences | "Show only items marked…" switches as NetNutrition lists them: Gluten Free Friendly, Halal, Heart Healthy, Vegan, Vegetarian. An item must carry every selected mark; items without dining-hall data hide | `PREFERENCE_SWITCHES`, `Allergens.hideReason` |
| Icons | Each allergen and preference has a line icon next to its name, always with the text label (never icon alone in the filter or food sheet) | `ICON` map in `web/index.html`; sources in `THIRD_PARTY_NOTICES.md` |
| Tree nuts and coconut | The Tree Nuts switch also hides coconut items and says "Includes coconut" | `ALLERGEN_SWITCHES` |
| Conservative hiding | With any switch on, an item is hidden if it lists the allergen, **or** has no allergen info, **or** has no ingredient list, **or** its ingredients mention the allergen without the dining hall's icon | `Allergens.hideReason`; keywords in `src/Allergen.js` (`inferredSwitches`) |
| Applies everywhere | Menu, Picks and Chef. Chef hides any plate that contains a filtered item; if every plate is hidden it says "No Chef plate fits your allergen filter today" | `viewMenu`, `viewPicks`, `viewChef` |
| Honest banners | Each filtered list says how many items are hidden and why. Menu's "Show hidden" works per meal, tags revealed items "Hidden by filter," and the banner switches to "Showing…" | `Allergens.bannerText`, `algBanner` |
| AI plates | Every Chef plate says the AI does not know about the student's allergies. Its foods show their allergens and open the full food sheet | `openPlateSheet` |
| Beef rule | Beef and unverified-ingredient items stay out of Picks and Chef and remain visible in Menu | `src/Rank.js` (`isEligible`), `src/Beef.js` |

## FDA labeling accuracy

| Control | Behavior | Where |
|---|---|---|
| Full label | Food sheet lists Serving size, Calories, Total fat, Sodium, Total carbohydrate, Dietary fiber, Total sugars, Protein, in label order | `web/index.html` (`sheetContent`) |
| Values as published | No value is rounded or recomputed. Missing values read "Not listed"; a "< 1 g" label reads "<1 g" | `lv()`, `src/Label.js` (notes) |
| Calorie context | "2,000 calories a day is used for general nutrition advice, but calorie needs vary." | food sheet |
| Net carbs | Defined on screen as total carbohydrate − dietary fiber, "Not an FDA label value" | food sheet, About |
| Diet claims | Vegan, Vegetarian, Halal, Gluten Free Friendly and similar are shown as "Dietary (as listed by the dining hall)", never as the app's own claim | `allergenGroup` |

## USDA / nutrition guidance

| Control | Behavior | Where |
|---|---|---|
| No personal targets | No daily calorie or macro target appears anywhere; the earlier 1,400 kcal / 160 g defaults were removed | `src/Config.js`, `src/Rank.js`; guarded by `tests/api.test.js` (no `goal` keys in payloads) |
| Standard ranking | Picks is the same for everyone: protein per calorie, lower net carbs rank higher, servings over 670 kcal rank lower | `src/Rank.js` (`scoreItem`) |
| Published plate rules | Chef's four plate styles use fixed limits shown in the Chef help sheet. Only the 670 kcal cap comes from a federal reference (one-third of the FDA 2,000 kcal diet); the rest are labeled as the app's own rules | `CONFIG.chef.plateLimits`, `HELP.chef` |
| Not advice | About says rankings and plates are general information, and to see a doctor or the campus Registered Dietitian for a medical diet, eating disorder concerns, pregnancy or other needs | About |
| No changes to official data | About says the app does not change or add to official nutrition data | About |

## My Plate

A manual meal calculator. It adds no API action, server write, Sheets row, Gemini call or analytics event.

| Control | Behavior | Where |
|---|---|---|
| Estimates | Totals are labeled estimates from the dining hall's listed servings. Six nutrients only; this is not a full FDA label, and sugar and sodium are left out | `MyPlate.totals`, `MyPlate.NOTES` |
| Missing data | Missing values are never counted as zero. A partly known total reads "Partial — N items missing [nutrient]"; a fully unknown one reads "Not available". A reported zero counts as known | `MyPlate.formatTotal` |
| Net carbs | Calculated per item as total carbohydrate − dietary fiber, floored at 0, and labeled "Not an FDA label value" | `MyPlate.snapshot`, `MyPlate.NOTES` |
| Manual, so no eligibility rule | Any food visible in Menu can be added, including beef and unverified items, with their existing labels. Picks and Chef rules don't change | `plateRow` |
| Filters | Adding an item hidden by an active filter requires an "Add hidden item?" confirmation that gives the reason. Items already on a plate are never removed by a filter change; they are marked and the plate warns. The plate never calls a food safe or free of anything | `continuePlateAdd`, `myPlateBody` |
| Menu changes | A saved item is marked "No longer listed in the refreshed menu" only against a complete, newer copy of the same meal. It stays on the plate and in the totals | `MyPlate.warnings` |
| Temporary storage | One tab's `sessionStorage`, validated on restore and cleared at the next 3 a.m. Eastern service-day change. This is not guaranteed erasure on tab close: browsers can restore or duplicate a tab's session. If storage fails, the plate keeps working in memory and says it may be lost on refresh | `MyPlate.createSession` |
| Floating summary | On phones, a summary joined to the tab bar appears once a plate has food. It shows calories only when every food has them, so a partial sum is never presented as a total | `renderMyPlateBtn` |
| Print / Save PDF | The browser's print window, with each food's status labels, the disclaimers, cross-contact statement, source and an Eastern timestamp. The app never claims a PDF was saved. Contexts where print may silently do nothing say so and link to the public app | `printMyPlate`, `plateLimitNote` |

## ADA / WCAG 2.1 AA

| Control | Behavior | How checked |
|---|---|---|
| Automated audit | axe-core 4.10.2, WCAG 2.1 A/AA rules: no serious or critical issues on any tab or sheet | `tests/ui/a11y.check.js` in the preview at 390×844 and 320×568 |
| Keyboard | Focus stays inside open sheets, Escape closes them, focus returns to the opener (including nested sheets) | manual, in the preview |
| Zoom / reflow | No clipped content or sideways scrolling at 200% zoom (≈200 CSS px wide) | manual |
| Names and targets | Every button and switch has an accessible name (for example "Hide items that list Milk"); tap targets ≥ 44 px | axe + `tests/page.test.js` |
| Contrast and color | Text contrast ≥ 4.5:1; allergens are text labels, never color alone | axe |
| Announcements | Filter counts are announced through a visually hidden live region | `#srLive` |
| Motion | Honors `prefers-reduced-motion` and `prefers-reduced-transparency` | CSS |
| Statement | About › Accessibility: target standard, what was tested and when, known limits, how to report a barrier | About |

## Disclaimers and transparency

| Item | Where |
|---|---|
| First-visit notice: student-built, not run by Auxiliary Services, data from NetNutrition, allergy and medical-diet guidance | shown once per device (`NOTICE_VERSION`) |
| About: not affiliated · data source and accuracy · allergens and cross-contact · not medical or dietary advice · AI-generated content · privacy · accessibility · contact | footer link on every tab |
| No university logos; "SUNY Oswego" names the dining halls only | About |
| Footer on every tab: "Unofficial · Data from SUNY Oswego Dining" | `footHtml` |
| "How this works" help on every tab | `HELP` |
| Privacy: no accounts, no cookies, anonymous counts via Vercel Web Analytics, allergen filter saved on the phone | About |
| Report a problem (also per item) opens an email to vpatel4@oswego.edu with the screen's context | `openContact` |

## Verification

| Check | Result |
|---|---|
| `npm test` (Node 22, `node:test`) | 286 passing at release |
| Volume test: 15 meals × 400–600 items | Day file builds in < 0.5 s and stays under the 2.25 MB server cache; allergen fields correct on every item; filter renders in ~33 ms; no filtered item leaked into Menu or Picks |
| My Plate browser checks (`tests/ui/my-plate.check.js`) | No failures in the fixture preview in Chromium at 390×844, 320×568, 820×1180 and 1440×1000, including focus, confirmations, rollover, denied storage and hostile text |
| My Plate accessibility | axe-core 4.10.2: no serious or critical issues on the empty plate, filled plate, food sheet and clear confirmation at 390×844 and 320×568, in the Chromium preview. Keyboard-only journey passed there with reduced motion on |
| My Plate print output | A 30-row plate with long names and partial totals produced a readable 4-page PDF from Chromium print media, with no app chrome |
| My Plate network and privacy | No network request during serving changes, removal or export in the preview; no plate key in `localStorage`; no plate analytics call in the code |
| Independent code review of the full change | 1 Critical and 5 Important found; Critical and 3 Important fixed with tests; 2 concerned the parked contact form |

## Limits

- **Dining hall data is the source of truth.** If NetNutrition omits an allergen icon or ingredient, the app can only hide the item (when a filter is on), not correct it.
- **Ingredient keyword matching is a backstop.** It deliberately over-matches (for example, "butter" counts as milk).
- **Cross-contact can't be known from menu data.** The app always says so.
- **Hours and menus can change** after the app last read them.

## Open items

1. **Allergen icons after deploy.** Every meal is re-scraped once to collect icons. This happens at the daily 04:00 ET sync, or immediately if the owner runs `enableDailySync` in the Apps Script editor (`startDailySync` only runs from its trigger). Until then, a filter hides most items as "incomplete info".
2. **VoiceOver pass.** Manual screen-reader test on iPhone, then update the date in About › Accessibility.
3. **Contact form.** Parked on branch `feat/contact-form`. It needs the `script.send_mail` permission, so the owner must re-authorize the script before it ships.
4. **My Plate print on real devices.** Not yet tested: desktop Safari, iPhone Safari, an installed home-screen app, and the Apps Script page, whose sandbox may ignore print. Those contexts are unverified, not passed.
5. **My Plate with VoiceOver.** Add it to the VoiceOver pass in item 2.

## Keeping this current

Any change to allergen display, the filter, label values, ranking or disclaimers must keep the rules in `AGENTS.md` (Product rules) and update this file in the same pull request.
