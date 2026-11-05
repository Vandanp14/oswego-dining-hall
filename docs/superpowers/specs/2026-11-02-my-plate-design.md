# My Plate design

Status: Approved by the owner on 2026-11-02, including the proposed defaults. Documentation only; implementation is not authorized by this document.
Date: 2026-11-02

## Intent and agreed scope

Let a student assemble foods from a dining-hall meal, change portions, and see estimated meal nutrition. The plate is temporary. The student can keep a PDF through browser printing; reopening and editing saved plates is out of scope.

The owner explicitly chose temporary use and PDF as sufficient permanent output. No meal history, accounts, cloud synchronization, personal daily targets, or server-side plate storage. Text sharing was discussed as optional and is deferred from the first version.

## Approaches considered

1. **Memory only:** zero browser persistence, but refreshing loses the plate. Too easy to lose work while browsing on a phone.
2. **Session storage plus local calculations and browser printing — proposed:** small temporary state survives refreshes; no additional plate API or server work. Browser session restoration can preserve session storage, so expiration must also be enforced in application code. This follows the direction discussed with the owner; the detailed defaults below remain proposals.
3. **Server session like NetNutrition:** adds server requests, state management, and a personal-data path to an intentionally shared read-only architecture. Unnecessary for the requested temporary calculator.

PDF export uses an HTML print layout and the browser print dialog. A PDF library or server PDF generator is unnecessary for the first version. The action is called **Print / Save PDF**, since available destinations and steps vary by browser. Do not promise a direct PDF download or successful saving just because the print dialog closed.

## Existing architecture and evidence

- `web/index.html` contains the frontend, pure helper script blocks, transport, local state, event delegation, mobile/tablet sheets, and a desktop detail panel.
- The `day` response already contains calories, protein, total carbohydrate, fiber, net carbs, and fat for all meals of the requested date. `expandMeal` restores wire keys before UI use.
- Sugar, sodium, and label rounding notes arrive through the lazy `ingredients` request. They are not required for this first version's six-nutrient calculator. Opening food details retains its existing lazy request.
- `api/read.js` and the Apps Script API remain read-only. Scraper, Sheets schema, Picks ranking, Chef generation, and day payload shape need no feature changes.
- The service worker caches the shell; menu data has a separate browser cache. Plate storage must be separate from both.
- Node tests extract inline script blocks into VM contexts. Preserve this pattern and the generated Apps Script UI workflow.

Live reference inspected on 2026-11-02: [Oswego NetNutrition](https://netnutrition.cbord.com/nn-prod/oswego), [public frontend script](https://netnutrition.cbord.com/nn-prod/Scripts/cbord_nn_ui_repsonsive.js). Its My Meal supports additions, 1–5 servings, removal, combined nutrition, and Printer Friendly. Observed additions and summary requests go to the server. A meal survived refresh while localStorage and sessionStorage were empty, suggesting a server session; the internal persistence was not inspected. Its print document calls `window.print()`.

## Proposed product defaults requiring review

These design recommendations were included in the owner's approval on 2026-11-02:

- One active plate for one `date|unitOid|mealName` scope. Browsing another hall or meal does not clear it.
- An add from another scope offers **Replace plate** or **Keep current plate** before changing anything. Cancellation preserves the existing plate and incoming selection is not queued.
- Portion control starts at 1 serving and supports 0.5–5 servings in 0.5 increments. The dining hall's exact listed serving text appears beside the multiplier; no conversion to grams or cups is inferred.
- A plate contains at most 30 unique item IDs. Adding an existing item increases its servings by the requested amount, capped at 5; announce when the cap is reached. Different stations with the same item ID merge within the same meal.
- Session key `fa2:my-plate:v1`; version 1; maximum serialized length 48,000 characters. This is a defensive bound, not a claim about browser quota or byte accounting. Typical plates should occupy a few KB.
- Expire at the next America/New_York 3 a.m. service-day rollover after creation. Store `createdServiceDate` separately from the selected menu date, so a tomorrow-menu plate also expires correctly. Restore, resume, and every plate operation check expiration.
- Clear plate requires confirmation when nonempty; removing the final item returns to the empty state directly.

## Interaction design

Use the existing light iOS-style system, fonts, tokens, and responsive sheet/panel infrastructure. No new framework or component library is needed for this feature.

- Add a **My Plate** button with unique-item count to the existing header controls, available from Menu, Picks, and Chef. Keep the existing three tabs. It is visible with count zero so the feature is discoverable.
- Food details gain a labeled servings control and **Add to My Plate**. Adding leaves the food details open and announces the result. No quick-add nested inside the existing whole-row button.
- My Plate opens in the existing sheet on phones/tablets and the existing panel on desktop. Distinguish `openMyPlateSheet` from the current `openPlateSheet`, which displays a Chef suggestion.
- Show the plate's hall, service date, and meal even when the underlying page is browsing elsewhere. Each row shows name, station, source serving text, servings controls, and a labeled Remove button.
- Show totals for calories, protein, total carbohydrate, dietary fiber, net carbs, and total fat. Include Print / Save PDF and Clear plate actions; disable export for an empty plate.
- Empty copy: **Add foods from the menu to see your meal totals.**
- Do not add Chef bulk-import in this version. Individual foods can still be selected through ordinary food details where already available.

All new controls use native buttons/selects, visible focus, descriptive names, at least 44px targets, and at least 4.5:1 normal-text contrast. Preserve existing modal focus containment, Escape dismissal, browser Back behavior, and desktop panel behavior. After row removal focus moves to the next row's Remove button, the previous row's Remove button if necessary, or the empty-state heading. Portion updates preserve control focus. Use the existing polite live region for concise action announcements; do not repeatedly announce every nutrient.

## Data and calculations

Keep a standalone pure helper block `<script id="my-plate">` in `web/index.html`, exporting `window.MyPlate`, following the existing Menu/Allergens helper pattern. Keep DOM rendering and browser print orchestration in the existing UI closure. This maintains a single canonical UI artifact and Apps Script compatibility.

Store `{version, createdServiceDate, scope, hallName, items}`. Each item contains `{itemOid, itemName, station, servingText, servings, nutrition, sourceUpdatedAt, allergens, diet, inferred, ingredientStatus, beefStatus, nutritionStatus, status}`. `nutrition` contains the six numeric fields listed above. Source snapshot values remain stable across refreshes; do not silently replace them when a new menu arrives. Re-adding a same-ID item uses the saved snapshot and only changes servings. Clear/remove and add again is the explicit way to refresh it.

Store only display metadata and the compact filter fields, not full ingredient lists or full meal payloads. Bound names to 300 characters, station/hall/serving text to 200, and each trait list to at most 40 strings of 100 characters. Invalid source identifiers and non-finite or negative nutrition values do not enter calculations. Missing or invalid nutrients normalize to null, never zero. Snapshot objects are copied rather than sharing references with cached menus.

For each nutrient, sum unrounded per-serving values times servings; round once for display to one decimal, dropping a trailing `.0`. When any item lacks that nutrient, show the known subtotal with **Partial — N items missing [nutrient]**. When all lack it, show **Not available**. Do not represent a known subtotal as a complete meal total. Zero is a valid reported value. Net carbs are `max(0, totalCarbsG - fiberG)` per item when both inputs exist, then multiplied by servings and summed.

Show **Estimated from the dining hall's listed servings. Actual portions and recipes may vary.** Always include **Net carbs = total carbohydrate − dietary fiber. Not an FDA label value.** Include the existing **2,000 calories a day is used for general nutrition advice, but calorie needs vary.** statement in the plate and export. The first version does not claim to reproduce a full FDA nutrition label: source rounding and less-than values can affect estimates, and sugar/sodium are omitted.

## Filters and source changes

My Plate is a manual calculator; it does not inherit Picks/Chef eligibility or calorie limits. Foods visible in Menu, including beef, unverified items, and missing-nutrition items, can be added with the existing status labels. This does not change Picks/Chef rules.

Respect active filters when presenting add actions. An item explicitly revealed through Show hidden can be added only after **Add hidden item?** confirmation explaining the filter reason. Existing plate entries remain when filters change; mark conflicts and incomplete information using `Allergens.hideReason` on their snapshot fields and warn **Some plate items are hidden by your current filters.** Never silently remove entries or call a plate safe/allergen-free.

On filter confirmation cancellation, retain servings and focus on the triggering control. If a scope replacement is also required, filter confirmation comes first; neither step mutates the plate until both are accepted. When fresh menu data is available for the plate's scope, flag source items no longer listed. Keep their snapshot with **No longer listed in the refreshed menu**; do not block calculations or export. Missing/unloaded source data alone must not trigger that flag. A complete refreshed meal is required for removal comparison.

## Session lifecycle and failures

Access sessionStorage through an injected adapter; reads, parsing, writes, and removal can all throw. Validate version, scope format, service dates, bounds, strings, lists, counts, nutrition, and servings on restore. Discard a malformed or expired snapshot as a whole. Do not let restoration change active hall, meal, date, or filters.

Keep live state in memory. If persistence fails, continue calculating and exporting, with a nonblocking message **Your plate works, but may be lost when you refresh.** Never fall back to localStorage or a server write. Clear/expiration clears memory and attempts storage removal. If removal fails, do not restore the old snapshot again during this page session. Expiry still prevents reuse after the service-day boundary.

Temporary means no deliberate persistent history, not guaranteed erasure on tab close: browsers can restore sessions or duplicate a tab's session storage. Tabs are independent after duplication. Display **Temporary on this tab. Resets at the next 3 a.m. Eastern service-day change.** Include a visible explanation when an expired plate is cleared.

## Print / Save PDF

Generate a dedicated `#myPlatePrint` region in the current document, populated from a copied plate snapshot at the moment the user exports. Escape all source text. Use DOM textContent or the existing escaping helper; no untrusted HTML, script, styles, image URLs, or arbitrary links from stored items.

Print media CSS hides the normal app, fixed navigation, sheets, scrims, and interactive controls, and shows the export at normal page width with black readable text. Include a title, hall, date, meal, source serving text and multiplier per food, estimated totals and partial-data labels, the source name/URL, export timestamp in Eastern time, and the statements above. Also include **Allergens as listed by the dining hall; cross-contact is possible. Talk to dining staff about food allergies.** Preserve relevant filter and source-removal warnings in the output. Avoid splitting individual item rows when practical; allow long plates to paginate. No app scrollbar clipping or fixed overlays in print.

Call `window.print()` from an explicit user gesture after synchronously preparing the region. Export makes no application network request and does not persist PDF bytes. Cancellation leaves the plate unchanged. `afterprint` may clean print-only DOM but must never clear plate state. Do not treat afterprint as proof of saving. A browser with no print method shows a clear unsupported message without destroying the plate.

Vercel Safari/Chrome and iPhone home-screen behavior require manual verification; PDF destinations vary. Verify the generated Apps Script iframe separately: sandbox restrictions may affect printing. If that environment cannot print, explain the limitation and link to the public Vercel app; do not imply that the temporary plate will transfer. Do not ship silent failure under the same action label.

## Boundaries, cost, and privacy

Adding, removing, changing servings, calculating, restoring, clearing, and printing introduce zero application API calls. Opening food details may still make its existing ingredients request; normal day/status refreshes continue independently. No new scraper work, Gemini calls, proxy actions, Sheets rows, or API fields.

Do not transmit plate items or totals in analytics or error reports. Existing generic page events can continue. Update About/privacy copy to explain temporary tab storage and user-initiated export, without promising automatic deletion on tab close. No new analytics events are necessary.

## Verification and acceptance

- Pure helper tests prove half servings, duplicate IDs, bounds, mixed/all missing fields, valid zeroes, net-carb derivation, round-once display, stable snapshots, and no mutation of menu data.
- Session tests prove refresh restore, creation-day expiry including tomorrow's menu and daylight-saving boundaries, corrupt/future-version/oversize rejection, throwing storage, and memory-only fallback.
- Integration checks cover cross-scope cancel/replace, filter conflict confirmation and later changes, source removal only with complete fresh data, focus restoration, capped portions, and empty/clear flows.
- Export tests prove escaped hostile names, no interactive app chrome, complete/partial labels, correct scoped metadata, no plate mutation on cancellation, and no transport calls caused by plate operations or printing.
- `npm test` passes. After implementation changes to `web/index.html`, run `npm run sync:gas` and include generated `src/Index.html` and `web/sw.js` in each relevant commit.
- Build fixture preview with `npm run preview`; manually verify 390×844, 320×568, tablet, desktop, keyboard navigation, reduced motion, and actual multipage print/PDF output. Test iPhone Safari/home-screen and Apps Script print support separately; record limitations honestly.

## Review and next step

The owner approved this design and requested the implementation plan on 2026-11-02. The plan lives at `docs/superpowers/plans/2026-11-02-my-plate.md` and covers pure state/calculations, session lifecycle, UI integration, print export, and final browser verification. Product implementation remains a separate next step after plan review.
