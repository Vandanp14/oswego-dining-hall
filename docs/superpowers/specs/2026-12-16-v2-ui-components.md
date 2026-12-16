# Oswego Dining v2 - UI Component Decisions

> **Order and status:** see [2026-12-16-v2-roadmap.md](2026-12-16-v2-roadmap.md). Parent design: [2026-12-15-v2-ui-design.md](2026-12-15-v2-ui-design.md).

Approved by the owner on 2026-12-16. Ten component studies were run on 2026-12-15 against the UI design doc, each choosing skills through the skill router. Each study's **recommended option (its section 3)** is the build spec. Where a study's "Conflicts for the owner" list disagrees with the resolutions below, the resolutions win. The combined mockup `docs/superpowers/mockups/2026-12-16-combined-v1.html` draws these choices.

Accent note: the studies were written while the accent was teal. The accent is now Lake blue (UI design 8.1); read every "teal" as "the accent". Token names are unchanged.

## Resolutions (approved 2026-12-16)

1. Community: spec wording. "Matches what I see" / "Doesn't match", counts as "n confirmations". "Report a change" swaps in place inside the food sheet (no stacked sheet). "Report a change" (availability) and "Report a problem" (mailto until the form ships) are two separate rows.
2. Submit buttons stay enabled. A missing required choice shows an inline error in a reserved slot (photo consent, report form).
3. Food sheet: pinned footer with the servings stepper and "Add to My Plate". Medium detent `max(72dvh, 480px)`, replacing 62dvh in UI design 6.5.1.
4. Rows: 12px photo gap, separator inset 80px. Bookmark is a sibling button; no chevron. "Show all n" uses `--text`, not the accent.
5. Picks: rank tile as a leading column, key number in the right column at 22/700 ink. Over-670 chip "Over 670 cal · ranked lower" (may wrap). Hide the photo tile on Picks only below 340px. Picks rows keep the 108px separator inset and the meta line "31 g protein · 4 g net carbs · 190 cal"; resolution 4 (80px inset, no net carbs) applies to Menu and search rows.
6. Chef: plate cards (study option B). Large title stays "Chef"; subline "AI-built dishes from today's menu."
7. Shell: search glyph, avatar and hall status are neutral (`--text`, `--text2`). The accent rule, in one sentence (roadmap S2 copies it into `AGENTS.md`): "Accent only for: selected chip, segment, tab or radio; primary button; focus ring; saved bookmark; standalone action links (not links in running prose)." Per-tab Help becomes a "How it works" link.
8. My Plate: per-row stepper; Clear plate acts at once with an Undo toast (6 s). The filters reset label is "Clear filters" everywhere.
9. Search: study option B. The "Today | All menus" switch, the "Search all past menus" button and the "Last served" group are left out until history search ships (roadmap S14), per UI design 11.2. Zero results show only `No foods match "name".` and the hint "Check the spelling or try a shorter word."
10. Account: one sheet with inline panes (no stacked dialogs). The Google button is 40px inside a 44px row (owner exception to the 44px rule). Delete confirmation keeps Cancel as the default focus.
11. Google button height and the photo rate-limit number: the photo limit is set by the backend spec when the upload endpoint is designed (roadmap S17).
12. Tab titles (Designer's call (2026-12-16), owner may override): below the shell, each tab shows a 34/700 large title (Menu, Protein Picks, Chef) and a one-line `--text2` subline. The date line is dropped, because the day chip says it. "How it works" is a 44px text link at the end of the subline on every tab, so it replaces the per-tab Help button and the "How ranking works" link.

## Top shell and hall/meal picker

**Top shell: research report (read-only, nothing edited)**

**1. Current state and gaps**

The design (6.1, 6.1.1–6.1.3, 7.4) and the mockup agree on the layout:
- **Title row:** one "Hall · Meal ▾" control, with search and avatar on the right.
- **Subline:** open/closed status under the title.
- **Chip row:** Today, Tomorrow, Filters · n.
- **Compact bar:** appears after 12px of scroll.
- **Picker:** a bottom sheet on phone, a popover at 700px and above.

Today's app (`web/index.html`) has `.mini` at :42, a `.seg.halls` hall bar, meal chips, `renderHalls()` and `hallStatus()` at :1445–1500, and a single `#sheet` that opens through `showSheet()` at :1652.

Biggest gaps:
1. **`.mini` is not interactive.** It has `aria-hidden` and no pointer events. The spec needs a real button, so the hidden state must be `inert` or `visibility:hidden`. Otherwise Tab lands on an invisible bar.
2. **The hall status text uses teal.** `.hs.open` and `.hs.soon` are `--accent-strong`, which breaks teal discipline (8.3). The mockup also tints the search glyph and avatar teal.
3. **Each tab's header identity and Help button have no home.** The new shell drops the date line, the tab h1, the `lede` text and the per-tab Help button. This is an owner decision (see 4).
4. **There is one bar height in the design but no variable for it yet.** `--stick` is hard-coded at :21 and the observer is `rootMargin:-8px`. The spec needs a JS-updated `--bar-h`.

**2. Options**

- **A. Two-row shell, picker sheet or popover (the approved design).** One control opens a sheet holding the hall list and the meal segments. The costs are 2 taps to switch and a top-of-screen control that is hard to reach one-handed. Hall status is readable only inside the picker or in the subline.
- **B. Same title control, but a small anchored popover on phone too.** It opens near the thumb-far top edge and is clipped at 320px. Hall status rows will not fit. Not recommended.
- **C. Chip rows only, with no picker.** A hall row plus a meal row of scrollable chips. It needs 1 tap but keeps 3 rows. This reverts the 5→2 row goal.

**3. Recommended: A, as a build-ready spec**

*Page header, scroll 0*
- Padding: `calc(env(safe-area-inset-top)+8px) 16px 8px`, on `--bg`. There is no blur at scroll 0.
- Title control: 44px high, button, `aria-haspopup="dialog"`, `aria-expanded`.
  - Text "Lakeside · Lunch" at 22/700, letter-spacing -.02em, `--text`, `nowrap` with ellipsis and `min-width:0`.
  - Chevron is Lucide `chevron-down`, 16px, `--text2`.
  - `aria-label` is "Lakeside Lunch, choose hall and meal". The visible text comes first, which satisfies 2.5.3.
- Search is a 44x44 button with Lucide `search` at 22px, color `--text`, `aria-label="Search"`.
- Avatar is a 44x44 target around a 32px circle, `aria-label="Account"`.
  - Signed out: `#E3E3E8` fill with Lucide `user-round` at 18px, `--text2`.
  - Signed in: the same fill with the initial at 14/600, `--text`.
- The mockup's teal glyphs are replaced by neutral ones (see 4).
- Subline: 13/500 `--text2`, `margin-top:0`, and it is plain text, not a button.
  - Copy: "Open until 2:00 p.m." / "Closes in 25 min" / "Opens at 5:00 p.m." / "Closed today". Today's `hallStatus()` strings, such as "Open till 2:00 PM", are reworded to match.
  - Weight 600 and `--text` for closing-soon and closed.
  - The subline is hidden when there are no hours, and status is never conveyed by color alone.
- Chip row:
  - Container: `margin-top:8px`, `padding:4px 16px`, `overflow-x:auto`, gap 8.
  - Chip: 36px visible height, hit area extended with `::after inset:-4px 0`, 14/500, radius 18, padding `0 14px`.
  - Unselected: `#E3E3E8` background, `--text2` text. Selected: `--accent` background, `#fff` text.
  - Today and Tomorrow are `aria-pressed` in a `role=group` labeled "Day".
  - "Filters · 2" uses `--accent-soft` with `--accent-strong` text when n>0, otherwise the unselected style. Its `aria-label` is "Filters, 2 on".
  - Press state is `scale(.97)` over 100ms ease-out, using explicit properties only.

*Compact bar (reuse `.mini`)*
- Shows when `scrollY>12`, and hides at ≤6 so it does not flicker.
- Height is `safe-top + 44px`, or `+56px` when a non-default subline shows.
- Background `rgb(249 249 251/.94)` with `saturate(180%) blur(18px)`, behind `@supports`. Fallback solid `#F9F9FB`. Bottom border .5px `--hair`.
- Left: "Lakeside · Lunch ▾" at 17/600 with an optional second line (12/500 `--text2`) such as "Tomorrow · 2 filters" or "1 filter".
- Right: the same search and avatar targets.
- Enter/exit is opacity plus a 4px translate over 200ms. Use `inert` while it is hidden.
- JS sets `--bar-h` on `:root`. `--stick` and `scroll-padding-top` (+8px) both read it.

*Picker (reuse `#sheet`)*
- Phone: the medium detent, titled "Hall and meal", with Done at 44px.
- Section label "Dining hall" at 13/600 `--text2`.
- Inset grouped card: radius 12, white, rows 56px minimum.
  - Row: hall name at 17/500, status at 13/500 `--text2` underneath, and a Lucide `check` (20px, `--accent-strong`) on the selected row.
  - ARIA: `role=radiogroup` with `role=radio` and `aria-checked`. Arrow keys move through it. Row press is `--press` with no transform.
- Section label "Meal", then `.seg` with 36px buttons and the hit area extended to 44px. Only the meals offered are listed.
- Under the segments: the meal hours via `mealSpan()`, at 13px `--text2`. A "All hall hours" link (44px, `--accent-strong`) opens the existing `openHoursSheet`.
- Selecting applies at once. Done closes and returns focus to the title control.
- Desktop (700px and above): `<div popover>`, 320px wide, solid white, radius 14, `--shadow-float`.
  - Positioned from `getBoundingClientRect` below the title control.
  - Opens with opacity and scale from .96 over 150ms, `transform-origin` at the top-left.
  - Includes `@starting-style` and Escape to close.
  - Has no chip row and keeps `#sideControls`.

*Reduced motion and contrast*
- Reduced motion: no transforms; 200ms opacity fades only, with no press scale.
- Under `prefers-contrast:more`, the bar is solid `#F9F9FB` with a 1px border and no blur.

*States to mock*
1. Default signed out.
2. Signed in, Tomorrow, Filters · 2, "Closes in 25 min".
3. Compact bar at 44px.
4. Compact bar at 56px.
5. Picker sheet with one hall "Closed today" and a check on the selected row.
6. Desktop popover.
7. Loading: skeleton subline in `#E8E8ED`, chips visible.
8. No hours data, so the subline is hidden.
9. 320px width with the title truncated.

**4. Conflicts for the owner**

1. **Teal on the search glyph, the avatar and hall status.** The mockup and today's `.hs.open` use teal, which 8.3 forbids. I recommend neutral.
2. **Dropped header elements.** Where do the date line, tab names, ledes and the Help button go? I suggest Help moves into the account sheet and the tab bar names the tab.
3. **Title separator.** The doc says "Hall - Meal" and the mockup uses "·". I used "·".
4. **Title size.** The doc says 22px but the mockup uses 20px. At 320px width 22px truncates the hall name, so I added ellipsis.
5. **Desktop duplication.** The side panel and the popover both choose hall and meal.

###### Addendum: skill router check

The picker and chip spec above stands after the router check. One motion rule from `animation-systems` is added: popover exit uses ease-in at 120ms, faster than the 150ms enter. This stays under the design's 150ms popover value, and I did not adopt the skill's 220–320ms range for small transitions. The picker sheet keeps its 340ms `--ease`.

**Router picks:** the router chose `liquid-glass`, `modern-css`, `animation-systems`, `beautiful-shadows` and `scroll-experiences`. I applied:
- `liquid-glass`: the `.94` alpha bar, the solid fallback, and the `prefers-contrast:more` rule.
- `modern-css`: the Popover API with `@starting-style`, and not relying on anchor positioning.
- `animation-systems`: the exit-faster-than-enter rule above.

I skipped `beautiful-shadows` because it is Tailwind-specific and the app already has `--shadow-float`. I skipped `scroll-experiences` because it covers scroll storytelling, not a collapsing bar. The unrelated hits (the OWASP audit, Google Sheets, and `gsap-scrolltrigger-storytelling`) were also skipped.

## Menu rows and favorites strip

**Menu list rows and favorites strip: research for sections 6.2 and 6.3**

Read-only: no repo edits, no git, no subagents. Sources were the design doc §§5, 6.2, 6.3, 6.10, 7, 8 and 10, `web/index.html` (`itemCard` ~l.1543, `itemMarks` l.950, `.item`/`.sth`/`.more` CSS l.72-100 and l.187-193), the approved mockup, `390-menu-scrolled.png`, and the skills. Station-icon tiles are not in the mockup beyond one soup glyph, so that mapping is my own and needs sign-off.

#### 1. What exists and the gaps

**Today.** A row is a `.row > button.item` with a 15/600 name, optional station line, "Ng protein · Ng net carbs · N cal", a teal "per 100 cal" line, and allergen chips with a "+n" overflow. Diet preferences show as icons only, and there is a chevron. Beef/Unverified are 11px tags inline with the name. Press is an inset `--press` pill (`.item::before`). `.sth` headers are sticky, uppercase, `--muted`. "Show all n" is a 48px button in `--accent`.

**Approved design.** 52px photo or tile, 17/600 name clamped to 2 lines, protein·cal meta, a 44px bookmark instead of the chevron, a full allergen line that never truncates, labeled preferences, a "Ran out" badge, a favorites strip, and a flat `--press` row state.

**Biggest gaps:**
1. **Nested buttons.** The bookmark cannot live inside `button.item` (invalid HTML). The row needs two sibling buttons.
2. **Allergen line.** "+n" overflow and icon-only preferences break §6.2 and WCAG 2.5.3 (accessible name must match visible words). Teal "per 100 cal" and a teal "Show all" break teal discipline (§8.3).
3. **Badges are 11px.** Beef and Unverified at 11px are below the 13px badge size and are not paired with icons.
4. **Contradictory separator math.** The doc says "inset 76 (16+52+8)", but the mockup uses a 12px gap with a 12px left pad, which also gives 76. With the doc's 16px pad and a 12px gap, the inset is 80.

#### 2. Options

**A. Faithful.** Row anatomy exactly as §6.2. Station headers use the existing `.sth` with an opaque `--bg`. "Show all n" is a footer button inside the group. Favorites are 152×56 cards. It is the simplest and the lowest risk. Downside: rows grow to about 100px once the allergen line wraps, so you see fewer rows per screen.

**B. Compact allergens.** Same as A, but the allergen line shows icons only, with the word in a tap-to-expand popover. It is shorter, but it breaks "show names as the dining hall names them" and 2.5.3. Rejected.

**C. A plus inline station emphasis.** Same as A, plus a leading 4px colored rail per station and a count pill in the header. It adds decoration and uses color as identity, which clashes with teal discipline and "content stays solid". Rejected.

#### 3. Recommended: Option A, build-ready

**Row markup.** `<li class="row">` holds two sibling buttons:
- `.item` fills the row with `padding-right:52px` and opens the food sheet. `aria-haspopup="dialog"`, accessible name is the food name.
- `.bm` is absolutely positioned: right 4, vertically centered, 44×44.

**Row box.** `min-height:68`, padding `8px 8px 8px 16px`, gap 12 between photo and text. The separator is a 0.5px `--sep` line starting at left 80 (16+52+12). This is the call on the arithmetic conflict above. Flag it (§4).

**Photo.** 52×52, radius 10, `object-fit:cover`, `alt=""`.
- Edge: `outline:1px solid rgba(0,0,0,.1); outline-offset:-1px` (make-interfaces-feel-better "Image Outlines").
- Placeholder color is the server's average color. Fade in over 150ms by `opacity`.

**Tile (no photo).** Same size and radius, fill `#EEEEF0`, 24px Lucide icon in `--text2` with `stroke-width:2`, `aria-hidden`.

**Name.** 17/600, line-height 22, `--text`, `-webkit-line-clamp:2`, `overflow-wrap:anywhere`.
- The full name stays in the DOM and in the button's accessible name.
- The food sheet shows it complete.

**Meta.** 14/400 `--text2`, `tabular-nums`. The format is `<b>31 g protein</b> · 190 cal`, with the bold part at 600 `--text`.
- Net carbs and per-100-cal leave the row (they live in the sheet).
- Picks rows keep a rank badge. Flag: §6.2 does not place the rank (§4).

**Badge line.** A `flex-wrap` container, gap `4px 6px`, margin-top 4. Each badge is 13/600, radius 6, padding `2px 8px`, with a 14px icon and the words. Badges may wrap inside a narrow column.

| Badge | Text | Colors | Icon |
|---|---|---|---|
| Ran out | "Ran out · 3 reports" | `--warn` on `--warn-soft` | `circle-alert` |
| Beef | "Beef" | `--beef` on `--beef-soft` | `beef` |
| Unverified | "Unverified" | `--unk` on `--unk-soft` | `circle-help` |
| Other states | "Nutrition missing", "Hidden by filter" | `--unk` on `--unk-soft` | `circle-help` for Nutrition missing, none for Hidden by filter |

**Allergen line.** `<p>` at 13/400 `--text2`, line-height 18, margin-top 4, wrapping freely, no ellipsis and no "+n".
- Listed: "Dining hall lists: " then each item as an inline-flex span with a 14px icon, 3px gap, and a trailing comma on all but the last.
- None: "None listed by the dining hall".
- No data at all: "Allergen info not available". This matches the existing string at l.845. Never show "None listed" when the data is simply missing.

**Preferences.** Same line style, as icon plus word ("Vegan", "Halal") at 13px, in a flex-wrap row directly under the allergen line. Drop the icon-only `role="img"` marks.

**Bookmark.** 44×44, Lucide `bookmark` at 22px.
- Unsaved: outline in `--text2`, `aria-pressed="false"`, `aria-label="Save Grilled Chicken"`.
- Saved: `fill:currentColor` in `--accent-strong`, `aria-pressed="true"`, label "Remove Grilled Chicken from saved".
- Crossfade the two glyphs over 150ms, opacity only.
- Pressing it scales the icon to .97 over 100ms.

**Press state.** `.item:active` sets background `--press` instantly (no transition in), and fades out over 150ms. No scale on the row.
- The §6.2 values replace the current inset pill (which was a deliberate fix for card-edge rounding). Keep the pill only if the owner prefers it; either meets the doc's intent.
- Under reduced motion, the press fade is dropped and the state still shows.

**Section header (`.sth`).** 13/600 uppercase, tracking .03em, `--text2` (was `--muted`).
- Opaque `--bg`, height 32. No blur: blur is reserved for the one top bar and the one bottom bar.
- Sticky at `top: calc(var(--stick) + <station chip row height>)`.
- Add `scroll-padding-top` / `scroll-margin-top` to match, so a focused row is not hidden (WCAG 2.4.11).
- The count reads "· 7" in `tabular-nums`.
- Each station is its own `<section>` so headers do not stack (current behavior).

**"Show all n".** A footer button in the group, 48px, 15/600, `--text` (not teal), with Lucide `chevron-down` 16px, plus a top 0.5px `--sep` line.
- `aria-expanded="false"`.
- After expansion, focus moves to the first newly revealed row and `#srLive` says "Showing all 12 Grill foods".
- Under reduced motion there is no height animation.

**Long names.** A 2-line clamp, then the full name in the sheet. At 320px the text column is about 160px, so a wrapped allergen line and a badge line are expected. Row height grows, which is fine.

**Favorites strip (§6.3).**
- Heading is "Your favorites here today", 13/600 uppercase, tracking .03em, `--text2`.
- Scroller: `display:flex; gap:8px; padding:0 16px 8px; overflow-x:auto; scroll-snap-type:x proximity; scrollbar-width:none; scroll-padding-inline:16px`.
- Card: 152×56, radius 12, `--card`, `--shadow-hair`, `scroll-snap-align:start`, padding 8, gap 8.
- Thumb: 40px, radius 8, with the same outline and tile rule as above (tile icon at 20px).
- Name: 14/600, 1 line, ellipsis allowed here.
- Meta: 13 `--text2`, `<b>31 g</b> · 190 cal`. Press shows `--press`.
- Each card is a `<button>` that opens the sheet. Cards are tab stops; no arrow-key interception.
- The container is `role="group"`, `aria-roledescription="carousel"`, `aria-label="Your favorites here today"`. Each card has `aria-label="Name, 31 g protein, 190 calories, 2 of 5"`.
- Hidden outright when empty. Filtered-out favorites are not shown (§6.3). Beef and unverified favorites follow Menu rules (visible, flagged).
- Cards have no bookmark; removal happens in the sheet or the account sheet.

**Station tiles, one Lucide icon per family:**

| Family | Lucide icon |
|---|---|
| Grill and entree | `flame` |
| Pizza and pasta | `pizza` |
| Salad and deli | `salad` |
| Breakfast | `egg-fried` |
| Dessert and baked | `cake-slice` |
| Drinks | `cup-soda` |
| Sides and soup | `soup` |
| Other | `utensils` (already in use) |

Match station names by keyword against the raw station name (e.g. grill|entree|homestyle).

**States to mock:**
- Row with a photo and one without.
- Saved bookmark.
- Ran-out badge.
- Beef row, with allergens.
- Unverified row, with preferences.
- A 3-allergen wrapped line.
- A "None listed" line.
- A very long name that clamps.
- Pressed row.
- A section header stuck, with a "Show all 7" footer.
- The favorites strip with 3 cards and one cut off at the edge.
- The empty case, where the strip is simply absent.
- A skeleton row (68px flat `#E8E8ED` blocks, 1→.55 opacity pulse over 1.2s).

#### 4. Conflicts for the owner
1. **Separator inset.** The doc says 76 = 16+52+8. With a 12px gap it is 80. Pick one (I recommend 12px gap and 80).
2. **Teal on "Show all n".** Current is teal (against §8.3). I used `--text`.
3. **Rank on Picks rows.** §6.2 does not place the rank badge (added in PR #24). Needs a spot, e.g. a 20px badge over the photo's top-left or a leading column.
4. **Net carbs dropped from rows.** This moves "Not an FDA label value" disclosure to the sheet only.
5. **Press shape.** Whole-row `--press` (doc) versus the existing inset pill.
6. **Badge size.** Beef and Unverified go from 11px to 13px with icons. The doc says "keep", so this changes size only.

**Router picks:** `modern-css` (applied: scroll-snap carousel row, `scrollbar-width`, logical props). `web-alive`, `scroll-experiences`, `daily-game-ux` surfaced but are marketing/game-UX tools, so I skipped them. The router found no list-row or carousel skill beyond the brief's list.

## Food sheet

#### 1. Today vs approved design, and gaps

**Today** (`web/index.html:91-102`, `:1586-1615`): one-height sheet capped at `88vh`, 36x5 grabber, 21/700 title, muted subline, text "Done". No photos, no bookmark. Stat tiles are 22/700. After the stats come a Servings select and a full-width "Add to My Plate" button. Allergens sit far below, after the nutrition table and beef check (`390-food-sheet.png`).

**Approved design** (6.5): two detents, bookmark and close at 44px, a 160px photo strip with an outside caption, 28/700 stats, and "Listed by the dining hall" all above the fold at 62dvh. It never places "Add to My Plate".

**Gaps:**
1. **Add to My Plate has no home.** The design's above-the-fold list leaves no room for it.
2. **The height budget fails.** About 420-480px of content is needed. 62dvh is 523px at 844, minus about 34px of safe area. A 2-line name or 2 chip lines overflows.
3. **Servings is a bare `<select>`.** It costs a tap plus a picker, and the "Servings" field is a stray label with no unit.
4. **Sign-in swap-in has no back target.** The grabber is the only way out, and the interface-principles skill's "never stack, obvious way out" is easy to miss here.

#### 2. Options for the plate action

**A. Pinned footer.** The action bar sits outside the scroll area at the bottom of the sheet: stepper (−, 1, +) plus a 48px primary button. It is always reachable at either detent. It costs about 68px, so medium must grow (the conflict flagged in section 4).

**B. Row under the allergens.** This keeps 62dvh. The action is hidden below the fold at medium, which makes the sheet's main job a scroll away. This is closest to today's layout.

**C. Header "Add" pill.** The header already holds name, bookmark and close. A pill squeezes the name to about 150px and breaks at 320px. Not viable.

#### 3. RECOMMENDED: A, pinned footer

**Sheet.** The surface is `--bg` and solid, with radius `14 14 0 0` as today. The scrim is 28% black. Medium is `max(72dvh, 480px)`. Large is `100dvh - 16px`. There are 8px of safe-area padding below the footer. Grabber: 36x5, radius 3, `--chev`, margin `6px auto 4px`. The grabber is a 44px-high hit zone (`role="button"`, `aria-label="Resize sheet"`). A tap toggles the detents, and a drag moves the sheet [apple §6: decel .998; spring damping .8, response .3; 7.1].

**Header.** Padding is `8 8 8 16`. The name is 22/700 with `-.02em` tracking, `text-wrap:balance`, and up to 2 lines. The subline is 13/400 `--text2`: "Lakeside · Grill · Lunch". Bookmark and close are 44x44 each (Lucide `bookmark` and `x`, 22px). Saved is `bookmark` filled in `--accent-strong` with a 150ms crossfade. Names: "Save Grilled Chicken Breast" and "Close". The old "Done" text is removed. A beef or unverified warning is a chip under the subline: 13/600, `--beef` on `--beef-soft` or `--unk` on `--unk-soft`, with the Lucide `alert-triangle` icon and words ("Contains beef", "Ingredients unverified").

**Photo strip.** It is 160px high with `scroll-snap-type:x mandatory` and 8px gaps. Each slide is 100% wide (up to a 4:3 crop via `object-fit:cover`), radius 12, `outline:1px solid rgba(0,0,0,.1); outline-offset:-1px` [feel-better "Image Outlines"], and fades in over 150ms after decode. Slides are tab stops labeled "2 of 5", with `alt="Photo of Name, taken Oct 22 at Lakeside"`. The caption sits outside the image: 13/`--text2`, "Photo from Oct 22 · Lakeside · 1 of 2", updated by `IntersectionObserver`. Reduced motion means no smooth scroll.

**No photo.** A single tile (160px high, `#EEEEF0`, radius 12, 40px station icon, `aria-hidden`) has no caption. The footprint stays so the layout does not jump.

**Stats.** One white card (radius 12) with 3 equal columns and 0.5px `--sep` dividers. Each column has the number at 28/700, `--text`, tabular, `line-height:1.05`, then a 13/`--text2` label: "protein", "calories", "net carbs*". The unit is "31 g". Under the card: 12/`--text2` "*Net carbs = total carbs − fiber. Not an FDA label value." Missing values show "Not listed" at 17/600 in the number slot.

**Allergens.** A white card with padding `10 14`. The title is 13/600 `--text2`: "Listed by the dining hall". Allergen chips are `.tag.alg` at 13px with the 14px icon, wrapping with no truncation. If none are listed, show "None listed by the dining hall". If the field is missing, show "Not available". Preferences go on a second line as icon plus word (15px icon, `--accent-strong` icon, 13 `--text` word), with the label "Preferences as listed by the dining hall" at 12/`--text2`.

**Pinned footer.** The bar is solid `--bg` with a 0.5px `--sep` top border. Padding is `10 16 (8 + env(safe-area-inset-bottom))`. The stepper is a `role="group"` named "Servings" with three parts: a 44x44 `minus` button, a 40px tabular value ("1", announced "1 serving") and a 44x44 `plus` button. Steps are 0.5 from 0.5 to 5, as today. The button is 48px high, `--accent` fill with white 17/600 text, radius 12: "Add to My Plate". It uses scale .97 for 100ms on press. On success the label becomes "Added · Undo" for 6s and `#srLive` says "Added 1 serving to My Plate". If the item is already on the plate, the label is "Update My Plate". Beef and unverified items keep the button, and My Plate's own rules decide.

**Below the fold (order).** Vote, Add a photo, Report a problem (mailto), nutrition table (9 rows), ingredients, disclaimer. Ingredients and the nutrition table use today's `.kv` rows.

**Sign-in swap-in.** The scroll area is replaced in place. The footer is hidden, and the header becomes a 44px "‹ Back" (Lucide `chevron-left`) plus the title "Sign in to report". Content is centered: a Lucide `user-round` icon in a 56px `--accent-soft` circle with `--accent-strong` glyph, a value line at 17/600 "Sign in to tell others what's still there.", a 13/`--text2` sub "Google sign-in. Browsing never needs it.", and the official Google button at 48px. Focus moves to the panel heading and Back returns it to the invoking control.

**Desktop.** The docked right panel is unchanged, with no detents and the grabber hidden.

**States for the mockup:** medium with 2 photos; no photo; 2-line name plus beef chip at 320x568 (body scrolls, footer stays); large detent scrolled to nutrition; "None listed by the dining hall"; item added (Undo state); sign-in panel; saved bookmark.

#### 4. Conflicts for the owner

1. **Medium detent.** I raised it from 62dvh to `max(72dvh, 480px)` to fit the pinned footer. If the owner keeps 62dvh, use option B and accept that the plate action is below the fold at medium.
2. **Teal rule (8.3).** The pinned "Add to My Plate" is a primary button, which is allowed. The stepper uses `--text`, not teal.

###### Addendum: skill router check

Section 3 below is unchanged: the router surfaced nothing that changes the spec. The three skills I applied add small refinements.

- **modern-css:** use `dvh` for the detents, `text-wrap: balance` on the name, and `scroll-snap` for the photo strip. The existing code already does most of this.
- **accessibility-overhaul:** 2.4.11 means the pinned footer must not hide a focused control. Give `.sheet-body` `scroll-padding-bottom` equal to the footer height (68px plus safe area). 1.4.11 means the stepper's − and + buttons need a 3:1 edge, using `--ctl-edge #8A8A90`. Keep the existing focus ring.
- **ui-component-arsenal:** the existing `.sheet`, `.tag.alg`, `.kv` and `.btn` classes are reused.

Router picks: the `route` query for "bottom sheet food detail photo carousel detents" returned mostly unrelated hits (google-sheets, canva, work-pets, figma, data-scraper), which I skipped. The relevant ones were `web-alive` (skipped, since it is for marketing sites and motion), `ecc:motion-patterns` (React-only, so I skipped it and used the apple-design springs), and `modern-css` (applied). I added accessibility-overhaul and ui-component-arsenal, which came from the brief.

## Community vote and report

Both docs conflict with each other on the vote wording and the report form. I couldn't confirm the row-level state wording in `index.html`, so section 3 builds it from the spec. Nothing was edited.

#### 1. What exists and the gaps

**Exists.** The mockup (`a-screens-v1.html:157`) has a "Is it still there?" block. It has two 44px pills, "Still here · 12" and "Ran out · 3" (`.on` is `--warn-soft`/`--warn`), and a line "3 reports · last 12 min ago". Today's app has only a `mailto` "Report a problem" link in `sheetContent`, `.seg`/`.btn`/`.toast`/`.sheet` styles, and `#srLive`. It has no community code.

**Gaps.**
1. Design 6.5.3 ("Still here" / "Ran out", "n reports") contradicts community spec 6.4 and 7 (no "available" claim, "confirmations" only, "Matches what I see" / "Doesn't match").
2. Design 6.5.3 specifies an inline report form (Ran out / Wrong photo / Wrong info / Other, 280 chars). Spec 8.1 specifies a separate "Report a change" sheet (Ran out / Not being served / Replaced / Back in stock, 60 chars). Design 6.5.4 and 6.5.3 also forbid stacked sheets.
3. No spec of any kind covers non-voting states (Warned, Disputed, Not supported), the offline "live updates unavailable" state, or the rate-limit copy.
4. The toast Undo lasts 6s (design 7.2), but the current `toast()` has no action and lasts 3.2s.

#### 2. Options

**A. Mockup literal.** Two pills, "Still here" and "Ran out", with counts. Simple, but it breaks spec 8.1 and 20 ("Reported available" is banned). It also mixes C with net votes. Rejected.

**B. Claim card plus vote pair, inline form (recommended).** One grouped-list card, "Availability". With a claim active it holds the claim sentence, a meta line and two 44px agree/disagree segments. With no claim it holds "Report a change". The report flow swaps in place in the sheet (design 6.5.4 pattern) instead of opening a second sheet. Slightly more build, but it complies with both docs.

**C. Menu-updates-first.** Voting lives only in the Menu updates sheet and the food sheet shows a link. Less clutter, but the spec puts voting in the food detail (section 7). Rejected.

#### 3. Recommended spec (B)

Tokens: `--warn #8A4B00` on `--warn-soft #FFF1D6`, `--ok #1F6B36` on `--ok-soft #E3F4E8`, `--ctl-edge #8A8A90`. Teal is for selected state and the primary button only (design 8.3). Lucide icons: `thumbs-up`, `thumbs-down`, `triangle-alert`, `circle-alert`, `clock`, `wifi-off`, `flag`, `chevron-left`.

**Food sheet "Availability" block (below the fold, before "Add a photo"):**
- Card: `--card`, radius 12, padding 14/16. Section label 13/600 `--text2`, uppercase.
- Claim sentence: 15/600 `--text`. Meta line: 13/400 `--text2`, tabular-nums.
  - Reported: "Student reported ran out" / "Reported 8 min ago".
  - Warned: "Students report ran out" / "2 confirmations · 8 min ago".
  - Confirmed: same sentence, "3 confirmations · 8 min ago".
  - Disputed: "Students disagree on availability" / "2 confirmations · 2 disputes".
  - Unknown: no claim line, just the "Report a change" button.
  - Not supported: no sentence in the sheet (spec 11.2 limits it to the updates sheet). Show nothing.
- State chip: 13/600, radius 6, padding 2px 8px, 14px icon. Warned, Confirmed and Disputed use `--warn`/`--warn-soft` with `triangle-alert`. Aging uses `--text2` on `#E3E3E8` with `clock`, plus the text "Aging, last confirmed 40 min ago".
- Vote pair: two buttons side by side, 44px high, gap 8, radius 10, 14/600, icon 16.
  - Labels: "Matches what I see" and "Doesn't match". The first-use line sits above them: "Vote on what you see right now. This is not a popularity vote."
  - Idle: `--bg` fill, 1px `--ctl-edge` border, `--text` label.
  - Selected: `--warn-soft` fill, `--warn` text, 700 weight, filled icon, `aria-pressed="true"`.
  - Net votes: 13px between the buttons, `aria-label="Net 2 votes"`. It is never worded as confirmations.
- Re-tapping withdraws the vote. Toast: "Vote removed", Undo, 6s, 200ms enter with an 8px rise. `#srLive` announces "Vote removed" or "Marked matches what I see".
- Optimistic update. On error, roll back and show an inline `role="alert"` line: "Vote not saved. Try again."
- The author sees the buttons disabled with "You reported this" (spec 9.3).
- Signed out: sheet content swaps to the sign-in panel (design 6.5.4), and focus returns to the same control afterward.

**Report a change (inline swap, back chevron):**
- Header "Report a change", sub "Chicken Fajita · Cooper · Lunch". Radio rows are 44px with a `--ctl-edge` ring.
- Options: Ran out, Not being served, Replaced with something else, and Back in stock (shown only when an unavailable claim exists).
- Replaced reveals a "What are they serving instead?" input, 60 chars, with a "0 / 60" counter (`aria-describedby`).
- Primary button: "Submit report", `--accent`, disabled until an option is chosen.
- Duplicate: "Someone already reported this change." with a "Confirm report" button.
- Rate limit: "You have reported the most items allowed this meal. Try again at the next meal." (`role="alert"`).
- Error: "Report not sent. Try again." The form is kept.
- Success: "Thanks. Students will see this as a report, not a confirmed fact." Focus moves to the heading.
- Outside the active meal: the button is disabled with "Reports open during the meal."
- The wrong photo / wrong info / other categories go in an unlinked "Report a problem" row (mailto until the backend ships, R4). The 280-char note is not used for availability.

**Menu row status line (one line under the existing meta, exactly spec 6.4):**
- 13/600, `--warn`, 14px icon, wraps, never truncated.
- Reported: reduced emphasis, `--text2`, no chip background.
- Warned and Confirmed: `--warn` on `--warn-soft` badge.
- Disputed: `--warn`, text only.
- Picks: Warned or Disputed adds a warning line, rank unchanged. Confirmed moves the item to a "Students report ran out" group below the list (phase 3).
- Chef: the "Availability update" block, no re-plan (phase 3).

**Unlisted food row:**
- Under "ADDED BY STUDENTS": name 17/600, "Reported at the entree station", meta, then the note in 13/600 `--text`: "Added by students. Not on the dining hall menu. No allergen or nutrition info."
- The note is always visible. While an allergen filter is on, add a second line: "Your allergen filter does not apply to this item."
- No nutrition numbers. Not in Picks or Chef.

**Menu updates entry:** a 44px row under the subline: "3 student updates" and "View" with a chevron. It only shows when relevant reports exist. The sheet shows the disclaimer (spec 20) and the "Report this item" flag.

**Reduced motion:** the pill fill fades 200ms and the toast fades without rising.

**States to mock:** Unknown, Reported, Warned, Confirmed, Disputed, voted, withdrawn with Undo toast, vote error, signed-out swap, report form (default, replaced, duplicate, rate limit, error, success), offline ("Live updates unavailable"), the unlisted row with and without a filter active, and a 320px view.

#### 4. Conflicts for the owner

1. "Still here" / "Ran out" (design 6.5.3 and mockup) against "Matches what I see" / "Doesn't match" (spec 9.1, 20). I used the spec.
2. Design: "n reports". Spec: "confirmations". I used confirmations.
3. Design: "Report a problem" inline (Ran out / Wrong photo / Wrong info / Other, 280 chars). Spec: "Report a change" (60 chars, Back in stock). I split them into two rows.
4. Spec 8.1 calls the report flow a bottom sheet. Design 6.5.4 forbids stacking. I used the in-place swap.
5. The mockup's `.on` state is a color fill only. I added a filled icon and bold text (spec 7).
6. In-sheet "Not supported" is hidden, per spec 11.2.

###### Addendum: skill router check

Applying form-craft changes two things in my spec. Submit is not disabled until an option is picked. It stays enabled, and tapping it with no option shows "Choose what changed." in a reserved error slot (`id="report-err"`, `aria-invalid`, `aria-describedby`). While sending, the button disables with a spinner and a double-tap guard. The server idempotency key matches the photo flow. A failed submit keeps every value.

Everything else in the earlier report stands.

Router picks: route surfaced ui-component-arsenal, form-craft, ui-ux-pro-max and ecc:motion-patterns. `find` added interface-principles and receiving-code-review (not relevant). Applied: form-craft (validation, submit states, error slots), interface-principles (undo over confirmation, covering loading, empty, error and undone states), ui-component-arsenal (reuse the existing `.seg`, `.btn`, `.toast` and `.sheet` in `web/index.html`, no library). Skipped: ecc:motion-patterns (React-only) and receiving-code-review.

## Search

**Search spec: full-screen view, "Today | All menus" scope, recents, results, zero-results.** Research only, no repo edits. Sources: design doc 6.6 / 5.1 R6, mockup screen 3, `web/index.html` :181 / :1890, HIG search-fields and Searching notes in design-knowledge, interface-principles, make-interfaces-feel-better, ui-ux-pro-max (Search rows).

#### 1. Current state and gaps

Today the app has an inline `#q` field at :1890. It re-renders the whole page on every input at :2096, and "No matches / Try another word" is its only recovery. The design doc 6.6 already covers the field, scope, grouping, recents, zero-results copy and R6 navigation. The mockup shows the layout.

Gaps:
1. **Contrast.** The mockup field is `#E3E3E8` with a `#6B6B73` icon and placeholder. `--muted` on that fill measures 4.13:1 and fails (doc 8.2). Placeholder and icon must be `--text2`.
2. **Row anatomy.** The mockup result rows show a chevron. Doc 6.6 says a bookmark. The mockup meta is 13px, but doc 6.2 says 14px.
3. **No dedupe or feedback.** The same food can appear at 3 halls and in several meals. Nothing says when the allergen, beef or unverified rules hide matches, and highlighting is not specified.
4. **No navigation spec.** "Opens the food sheet" has no rule for what happens to search, and nothing links a result back to its hall and meal.

#### 2. Options

**A. Faithful full-screen (doc 6.6 plus mockup).** Field and Cancel in a 44px row, segmented control, grouped results. The tab bar is hidden and a tap opens the food sheet over the search view. This is simple and matches the approved mockup. Its weak point is that a result shows no way to see the item in its hall menu.

**B. A, plus sheet-aware navigation and a filter note.** It keeps A's layout. The sheet opens over search so Back returns to the results. Today results get a "Show on Menu" action in the sheet, which closes search, sets hall and meal, and scrolls to the row. A one-line note reports matches hidden by filters. This costs a little extra logic and gives the full flow.

**C. Overlay results on the Menu.** The field becomes inline and results replace the list. It is the cheapest option and is what the app does now, but it contradicts the approved full-screen design and R6 and leaves the scope control crowded. I rejected it.

#### 3. RECOMMENDED: B

**View.** Full screen on `--bg`, no open animation (doc 6.6). Reduced motion needs nothing extra. Opening pushes a history entry. Focus goes to the field. Tab bar and plate bar are hidden. The top bar is frosted, with solid content below it (the single permitted top bar).

**Field row (44px, padding 8px 12px).**
- Field is 36px high, radius 10, fill `--fill`. It has a 17px Lucide `search` icon in `--text2` at 9px inset.
- Input is 17px/400 `--text`. Placeholder is "Search foods at every hall", in `--text2`.
- Attributes: `type="search"`, `enterkeyhint="search"`, `autocomplete="off"`, `autocapitalize="none"`, `spellcheck="false"`, `aria-label="Search foods"`.
- Clear "x" is a 44px target. Use `-webkit-search-cancel-button` replaced by a Lucide `x-circle` in `--text2`.
- Cancel is a text button, 17px/400, `--accent-strong`, min 44px target, 12px left gap.

**Scope.** Existing `.seg`, margin 0 12px 8px. Labels "Today" and "All menus". `role="group"` named "Search scope", with `aria-pressed` on each button (or a radio group). Tapping it reruns the query and keeps the field focused.

**Group headers.** 13/600 `--text2`, margin 14px 16px 6px, as list headers. Use `h2` for them. Hall subheads inside Today are 13/600 `--text2` and non-sticky.

**Today scope groups.**
- "Today", with hall subgroups.
- "Tomorrow".
- A trailing outlined button, "Search all past menus" (see zero results below).

**All menus scope.** Today and Tomorrow groups first, then "Last served". Each Last served row shows the meta "Lakeside · Dinner · Thu, Nov 12".

**Result row.** Same as doc 6.2, 68px minimum, in an inset card.
- 52px thumbnail or station tile. Photos use `alt=""`.
- Name is 17/600, 2 lines max. Matched characters are wrapped in `<mark>` with `background:none; font-weight:700; text-decoration: underline 2px var(--text)`. This does not use teal and does not rely on color.
- Meta line is 14/400 `--text2`, tabular-nums: "Lakeside · Lunch · 11–2".
- Allergen line follows doc 6.2. The beef and unverified badges stay.
- Bookmark is 44x44, `aria-label="Save {name}"`. No chevron.
- Row `aria-label` is "{name}, {hall}, {meal}".

**Dedupe.** One row per food per group, collapsed by `itemOid`. Where one food appears at several halls, the row lists them in the meta line, e.g. "Lakeside, Cooper · Lunch". The row opens the occurrence at the top-ranked hall.

**Recents (empty query).**
- Header "Recent searches" with a "Clear" text button at the right (15/600 `--accent-strong`, 44px target).
- Up to 8 rows, 44px each, Lucide `history` 18px `--text2`, 17px text. Tapping a row fills the field and runs the search.
- Stored in `localStorage` only. A query is saved on Enter or on opening a result, not on every keystroke.
- No recents: show nothing. Do not show an empty hint.

**Matching.** uFuzzy with `intraMode:1` (one typo tolerated). It searches a deduped name index built from the `day` payload, and `uFuzzy.highlight` renders the ranges. Debounce 150ms. Cap rendering at 50 rows per group, plus "Show all N" if more.

**Filters.** Allergen, beef and unverified rules apply as in Menu. A 14/`--text2` line under the scope control reads "3 matches hidden by your filters" with a link-styled "Show hidden". Hidden items stay available in Menu, per the product rules.

**Zero results.** Centered 17/600 `--text`: `No foods match "name".` Below it is a 15/`--text2` hint. In Today scope there is a button "Search all past menus" (44px, white card, `--accent-strong` text). In All menus scope the copy is "Nothing found. Check the spelling or try a shorter word."

**Loading.** Today scope is instant, from the already-loaded `day` data. All menus scope shows 4 skeleton rows (doc 6.10 flat pulse) while the history index loads. `aria-busy` is set on the list.

**Error.** "History did not load." with a "Try again" button. Today results stay visible above it.

**Keyboard.**
- Enter blurs the field and saves the query to recents.
- A drag on the results dismisses the keyboard. Use `scrollend`, or the `touchmove` fallback.
- Use `visualViewport` so bottom content is never covered, and set `scroll-padding-bottom` to the keyboard height.
- Escape closes search.

**Opening a result.**
- The food sheet opens over search, and search stays in place so Back returns to the results.
- A Today or Tomorrow result gets a "Show on Menu" action in the sheet. It closes search, sets hall and meal and date, scrolls to the row, and flashes a 600ms `--accent-soft` highlight (a static highlight under reduced motion).
- A Last served result opens the sheet read-only, with the line "Last served Nov 12, Lakeside Dinner" and no "Show on Menu".

**Announcements.** `#srLive` says "12 results" after the debounce. It says "No results" on zero results. It does not announce on every keystroke.

**Mockup states to draw.**
1. Empty query with recents.
2. Typing, with highlights, in Today scope.
3. All menus with "Last served".
4. Zero results in Today scope.
5. All menus loading.
6. Keyboard open.

#### 4. Conflicts for the owner

- **Placeholder and icon color.** The mockup uses `--muted` on `#E3E3E8`, which fails. This spec uses `--text2`.
- **Result trailing control.** The doc says bookmark, and the mockup shows a chevron. This spec follows the doc.
- **"Today" scope label.** It includes Tomorrow. The doc keeps the name "Today", which is slightly ambiguous.
- **Cancel color.** `--accent-strong` is not one of the four teal jobs in 8.3. The doc 6.6 text mandates it, so I kept it.
- **"Search all past menus" before slice 7.** All menus needs the Supabase history, which ships in slice 7. In slices 1-2, doc 11.2 says to leave the scope switch and this button out. Do the owners want that, or a stub?

###### Addendum: skill router check

Applied the router's pick, `state-and-data-fetching` (framework-neutral parts only). That adds three rules to the recommended spec in my earlier report.

- **Four states.** The "All menus" history load renders exactly one of loading, error, empty or results. The error state keeps Today's results visible above it and gives "Try again".
- **Race safety.** Stale responses must not paint. Use an `AbortController`, or a request counter that ignores any response that isn't the latest. This covers typing and switching scope while the history index is still loading.
- **Derive, don't store.** Results, groups and the "N hidden by your filters" count are computed from the query, scope, filters and index at render time. They are never kept as a second copy of state.

Router picks:
- Surfaced: `state-and-data-fetching`, `impeccable`, `ecc:search-first`, `ecc:exa-search`, `figma:figma-generate-design`, and some unrelated hits (property listings, literature review, caveman-stats).
- Applied: `state-and-data-fetching`, as above.
- Not applied: `ecc:search-first` and `ecc:exa-search` are about web and library research, not this UI. `figma:figma-generate-design` needs Figma and isn't a vanilla web build skill. `impeccable` ranked low and duplicates the design skills already read.
- I did not run the router's `record` command, because the brief is read-only.

The rest of my earlier report stands: Option B, with recents, uFuzzy matching and highlights, the zero-results recovery, and the conflicts list for the owner.

## Account and sign-in

**1. Where the design and app stand**

- The design doc 6.7 and the mockup 4 fix the section order (Saved foods, Alerts, Your photos, Sign out, Delete account). They don't spec the sign-in panel, the alert permission and iOS states, the empty states, or the delete confirmation layout.
- The app already has `.sheet` (:91), `.sw`/`.tg` (:127), `.btn`, `.done` and `.dlg`. It has no avatar and no account code.
- Gaps the skills point out:
  - Google's rendered button is 40px tall, which breaks the 44px rule.
  - The delete confirmation would stack a dialog on a sheet. interface-principles says never stack modals.
  - The alert switch must not trigger the permission prompt directly. The favorites spec requires an explainer, then a separate "Allow notifications" tap.
  - The mockup's "Remove" is a 14px text control with no 44px target and no undo.

**2. Options**

- **A. One sheet, inline panes.** Delete confirm, the alert explainer and the Show all list all expand or replace content inside the sheet, with a Back control. This is the same pattern as the photo flow (6.9), with no stacking.
- **B. Sheet plus `.dlg` for delete.** This reuses existing code, but it stacks modals and needs focus handling in two layers.
- **C. Pushed Favorites and Settings screens.** The favorites-push spec 6 allows this. It adds routing and is too heavy for slice 2.

**3. Recommended: A**

Source tags: [iface] interface-principles, [apple] HIG notes, [a11y] accessibility, [feel] make-interfaces-feel-better.

**Avatar**
- 32px circle, with a 44px hit area from padding.
- Signed out: fill `--seg`, Lucide `user` glyph 18px in `--text2`.
- Signed in: Google photo, or an initial at 14/600 `--accent-strong` on `--accent-soft`.
- `aria-label="Account"`, `aria-haspopup="dialog"`.

**Shared sheet chrome**
- Existing `.sheet`: solid `--bg`, radius 14 top, `.grabber`, H2 21/700.
- Medium detent signed out, large signed in.
- Done is 44px.
- Section header: 13/600 `--text2`, margin 14 16 6.
- Cards: `--card`, radius 12, margin 0 12 (mockup values). Hairline 0.5px `--sep`, inset 16.
- Rows: min-height 56, padding 8 16, 16px text, gap 12.
- Open and close use the existing 340ms `--ease`. Press is `scale(.97)` over 100ms [feel].

**Signed out**
- Title "Account".
- Value line, 15/400 `--text2`: "Sign in to vote, report problems, add photos and get alerts."
- Google button, centered. Use GIS `renderButton` with `theme:outline`, `size:large`, `text:signin_with`, `shape:rectangular`, `logo_alignment:left`, width 280. It is 40px tall and rendered by Google, so it can't be restyled. Sit it in a 44px row. Never show a custom or teal "Google" button. Do not use One Tap or auto-prompt.
- Under it, two 13/400 `--muted` lines: "Other students never see who reported or voted." and "Oswego.edu Google accounts count toward confirmations. Other accounts can still report."
- Below that, "Saved on this phone · n" with rows: 40px thumb or station tile, name, a 44x44 "Remove" button (14/500 `--text2`, name "Remove Chicken Tikka"), then "Show all n" after 5 rows.
- Footnote, 13 `--muted`: "Saved foods stay on this phone until you sign in. Safari and the Home Screen app keep separate lists."
- Empty state: "Tap the bookmark on any food to save it."

**Signed in**
- Subline is the email, 13 `--muted`. It shows only on the student's own device.
- Saved foods rows show a "Today · Lakeside · Lunch" subline at 13 `--text2` when served today.
- Remove shows a toast "Removed Chicken Tikka" with Undo (6s).
- Show all expands inline, `aria-expanded`, and becomes "Show fewer".

**Alert row**
- Lucide `bell`, 22px, `--accent-strong`.
- Label "8:00 a.m. alert", subline "When a saved food is on today's menu".
- `.sw` with `role="switch"` and `aria-checked`.
- Note line: "Sent about 8:00 a.m., at most once a day. Not scheduled to the minute."
- States:
  - **Off, push supported.** Tapping the switch does not flip it. An inline panel opens: "Alerts are sent about 8:00 a.m., at most once a day. Stop any time here." with a primary `.btn.go` "Allow notifications" and a link-style "Not now". Only this button calls `requestPermission()`. Focus moves to it.
  - **On.** The switch is on.
  - **Denied or blocked.** The switch stays off. Subline: "Notifications are blocked. Turn them on in Settings > Notifications > Oswego Dining." The prompt never reappears.
  - **iOS in a Safari tab.** The panel title is "Add to Home Screen first". Steps: (1) Share, (2) Add to Home Screen, (3) Open Oswego Dining, (4) Sign in again, (5) Turn on alerts. Then "Saved foods in Safari stay in Safari." and "No App Store download needed." Lucide `share`, `square-plus`.
  - **Unsupported browser.** Subline "This browser can't receive alerts." Keep the row so the layout doesn't change.
  - **Signed-out sheet.** No alert row.

**Your photos**
- 40px thumb, name, status tag.
- Tag: 12/600 with an icon and radius 6.
  - Pending: `--text2` on `--seg`, Lucide `clock`.
  - Approved: `--ok` on `--ok-soft`, `check`.
  - Rejected: `--warn` on `--warn-soft`, `x`, with the reason in 13 `--text2` underneath.
- Empty: "Photos you add from a food's page show here."

**Sign out**
- Plain row, text `--accent-strong`, no confirmation.
- It also removes this device's push subscription.

**Delete account**
- Row text `--beef`.
- It replaces the sheet content with a Back control.
- Title "Delete your account?", 15 `--text2` body: "This deletes your saved foods, alerts and photos. Your reports and votes stay, without your name."
- Buttons, full width, 48px:
  - "Delete account" in `--beef` text on `--beef-soft`. It is deliberately not red-filled.
  - "Cancel", default focus.
- Escape and Back cancel.
- While deleting, the button reads "Deleting…". On error: `role="alert"` "Account not deleted. Try again."

**States to mock:** signed out with 0 and 3 saved foods; signed in; the alert panel (off, explainer, iOS install, blocked); Rejected photo; the delete confirmation.

**Accessibility**
- `role="dialog"` with `aria-modal="true"`, focus trapped, background `inert`, Escape closes.
- Pane changes announce through `#srLive`.
- Reduced motion: switch and pane changes become 200ms fades.

**4. Conflicts for the owner**
1. The Google button is 40px, below the 44px rule. Needs an owner exception.
2. HIG says a destructive alert should not default to Cancel. The design doc says Cancel is the default focus. I kept the design doc.
3. Rejected tag colors. I used `--warn`, because `--beef` is reserved for beef.

Router picks: the router surfaced no relevant skills. Its hits were Google Sheets, Google Drive, Nutrient, e-sign, Rails security, notifications-ops and canary-watch, all unrelated. I applied the brief's list instead.

## Add a photo

**Deliverable: Add a photo flow (design doc 6.9, 6.5.3, 6.5.4). Read-only, no repo files touched.**

#### 1. Today vs gaps
Doc 6.9 gives four steps (source, preview, upload, done) and six errors. Mockup screen 5 shows the preview step only: 250px image, caption, fake checkbox, `.btn` 50px, `.btn2` 50px, "Cancel" top right. Doc 6.5.4 covers the sign-in swap. v1 has no upload flow.

Gaps:
- **Disabled submit.** Doc 6.9.1 says "Upload photo" is disabled until the box is checked. form-craft bans a disabled submit as the only signal.
- **Missing states.** No processing state (decode and resize take 100-600 ms). No states for in-flight cancel, retry, or what the uploader sees in the carousel.
- **No preview on early errors.** Too large, too small and unreadable errors happen before any preview exists, so "keeps the preview" (6.9.3) cannot apply.
- **Offline copy.** "The photo is kept" is only true while the sheet stays open.

#### 2. Options
**A. Inline stepper in the sheet (doc's approach).** Source, processing, preview, uploading and done replace the sheet content. Native `<label>`+`<input type=file>` controls. Cost: about 5 small panels. Fully native, no new permissions.
**B. Open the OS picker straight from the "Add a photo" row.** iOS shows its own Take Photo / Photo Library sheet. This saves a tap, but you lose the "Food only. No faces." rule line before capture, and `capture` can't be forced. It can't show the rule or consent first.
**C. In-app camera via `getUserMedia`.** Custom viewfinder. Adds a permission prompt, custom a11y and orientation bugs. Violates form-craft "native first". Rejected.

#### 3. RECOMMENDED: A, with fixes
**Shell.** Sheet at large detent. Header: title "Add a photo" 22/700, subline food name 13 `--text2`, "Cancel" 44x44 right, 16/600 `--accent-strong`, name `Cancel adding photo`. On step change, move focus to the title (`tabindex=-1`); crossfade 150 ms. Sign-out state: swap to the 6.5.4 sign-in panel, then return to the Source step.

**Step 1, Source.** Rule line 15/600 `--text`: "Food only. No faces." Help 13 `--text2`: "A moderator reviews photos before they show." Two 50px buttons, radius 12, 12px gap. Take photo: primary `--accent`, white 17/600, Lucide `camera`. Choose from library: white, `--accent-strong`, `image`. Each is a `<label class=btn>` wrapping a visually-hidden file input (`accept="image/*"`; the first adds `capture="environment"`), with `:focus-within` ring. Inputs also give the keyboard path.

**Step 2, Processing.** Frame 250px high (`min(250px,30vh)`), `#E8E8ED`, radius 12, opacity pulse 1 to .55 over 1.2s. Text 15 `--text2`: "Preparing photo…" in `aria-live=polite`. Static under reduced motion.

**Step 3, Preview.** `<img>` with `object-fit:contain` on `#EEEEF0`, radius 12, alt "Preview of your photo of Grilled Chicken Breast". Caption 13 `--text2`: "Oct 22 · Lakeside". Help line: "Location data is removed before upload." Consent row: native checkbox restyled 22px, radius 6, border 1.5px `#8A8A90`, checked `--accent` with a white tick. Whole row `min-height:44px`. Label: "I took this photo and agree it can be shown in the app." Buttons: "Upload photo" (primary) and "Retake" (white, `--accent-strong`, Lucide `rotate-ccw`). **"Upload photo" stays enabled.** Tapped unchecked, it shows a `role=alert` error, "Tick the box to confirm you took this photo.", sets `aria-invalid` and focuses the checkbox. This is the first error shown, and it clears on change. Retake clears the consent box (consent belongs to one photo).

**Step 4, Uploading.** Button text becomes "Uploading…" with a 16px spinner, and a double-tap guard. Retries reuse the same UUID. Retake and the checkbox are disabled. After 1s a bar appears: 4px high, track `#E3E3E8`, fill `--accent`, `scaleX` transition 200ms linear. It is `role=progressbar`, name "Upload progress", with a visible "62%" 13 tabular. Announce through `#srLive` at 25% steps only. Cancel aborts the XHR and returns to the preview.

**Step 5, Done.** Title "Thanks". Body 15: "Thanks. A moderator reviews photos before they show." 96px thumbnail. Tag: Lucide `clock` + "Pending review", 13/600, `--warn` `#8A4B00` on `#FFF1D6`. Button "Done" (primary) returns to the food sheet. Announce "Photo sent for review."

**Errors.** Slot reserved above the buttons, `role=alert`. Box: `--warn` text on `#FFF1D6`, radius 10, Lucide `circle-alert`, 14/500. Copy per 6.9.3. Errors before a preview exists (too large, too small, not readable) stay on the Source step. Errors after a preview (offline, server error, rate limit) keep it.
- **Offline:** "Upload photo" stays. Also clear the error on the `online` event. Rewrite the copy as "The photo is kept while this sheet is open. Try again when you have signal."
- **Rate limit:** hide "Upload photo"; show "Done" only.
- **Server error:** "Upload failed. Try again."

**Uploader's carousel.** Their pending photo is slide 1, only for them. Caption: tag + "Your photo · Only you can see this". Alt "Your photo of Grilled Chicken Breast, pending review". It counts in "1 of 2". If the item has no approved photos, it replaces the station tile. Rejected photos appear in the account sheet only. After upload, the "Add a photo" row stays.

**Motion.** Press `scale(.97)` over 100 ms. Reduced motion: no pulse, no bar transition, 200ms opacity fades.

**Mockup states to draw:** source; processing; preview unchecked; preview checked; consent error; uploading 62%; done; the six errors; carousel slide with Pending tag.

#### 4. Conflicts for the owner
1. Disabled "Upload photo" (6.9.1) vs form-craft. I recommend the enabled button with an inline error.
2. 6.9.3 "keeps the preview" cannot apply to early rejections. I recommend staying on Source.
3. The community spec 16.2 sets no photo rate limit, so "most photos allowed today" needs a backend number.
4. "The photo is kept" is true only while the sheet is open. Choose between rewording it and persisting blobs in IndexedDB.
5. Cancel (mockup) vs back control (6.9). I used Cancel.

###### Addendum: skill router check

Router picks: it returned only unrelated hits (capcut-upload, google-sheets, kotlin, image-director, imagegen) and the "Mobile and native UI" category. I skipped all of those. I read only `ecc:accessibility` (WCAG 2.2 AA across web/iOS/Android), which confirms the existing a11y choices and adds no new rules. The skills I applied are the brief's: form-craft and accessibility-overhaul (required), plus interface-principles and the design doc 6.9 / 6.5.4. No spec change.

The final report (sections 1 to 4) stands as sent above. The first four points are Conflicts 1 to 4 (disabled submit, early-rejection preview, missing photo rate-limit number, "photo is kept" wording). The fifth point is Conflict 5 (Cancel versus a back control).

## Picks

**1. Current state and gaps**

Today's row is a 32px rank tile (1 solid teal, 2-3 soft teal, rest grey) plus name, a "30g protein · 2g net carbs · 79 cal" line, and a teal 13px "38g protein per 100 cal" line, with a chevron. The header, hall/meal switcher and Filters chip are the shared shell. The help text is a sheet (`picks` in web/index.html ~1266). Three empty states exist: allergen filter, no data, and nothing verified. The v2 design (6.4, 6.8) says the key number is 22/700 `--text`, right-aligned, with the label "g protein per 100 cal" at 13 `--text2` underneath. The rank tile stays, and the secondary line is 14 `--text2`.

Gaps:
- The key number is the quietest thing on the row. It is 13px teal, below the macros (apple-design, interface-principles).
- The 670 kcal penalty is invisible. `src/Rank.js` subtracts `0.05 × (kcal − 670) × 10`, so an item can rank below its protein density and the user cannot see why.
- Rank order is not monotonic in the key number, because the score also uses an efficiency scale-up, total protein and a net-carb penalty. Steak Sauce shows 21.5 and sits below Dr Pepper at 26. The explanation must say "ranked by a score", not "sorted by this number".
- Fixture data looks wrong: Dr Pepper with 20 g protein, and condiments at #1 and #3. This needs a data-quality guard. It is outside this component.
- Confirmed "ran out" items need a group below the list (community spec 12, phase 3). The design doc does not wire this up.

**2. Options**

A. Right-aligned stat. The rank tile sits left, then a 52px photo or tile, name (17/600) and a "31 g protein · 190 cal · 4 g net carbs" line. The 22/700 number sits right with its 13 label under it. Trade-off: it matches doc 6.4 and scans fastest, but with a 52px photo plus a 22px number the name column shrinks to about 130px on 320px phones. The name wraps to 2 lines.

B. Number-first stacked. The key number is a 22/700 line above the name, inside the text column, with a rank chip. No right column. Trade-off: there is plenty of width, but it contradicts 6.4 and makes the row taller.

C. Podium plus list. The top 3 get larger cards (a 72px photo and a 28/700 number) and ranks 4+ use option A rows. Trade-off: it gives rank 1-3 clear emphasis, but it adds a second row layout. That breaks the "same markup in four places" rule (6.2) and is heavy for a list of 25.

**3. Recommended: A, with the top-3 distinguished by the rank tile only**

Row (shared 6.2 markup plus rank):
- Min height 68px. Padding 8 8 8 16. Separator inset 108px (16 + 28 rank + 8 + 52 photo + 4), 0.5px `--sep`.
- Rank tile: 28×28, radius 8, 14/700 tabular. #1 is `--accent` with #fff text. #2-3 are `--accent-soft` with `--accent-strong` text. #4 and below are `--bg` with `--muted` text. Its accessible name is "Rank 1".
- Photo or station tile: 52×52, radius 10, per 6.2. At 320px width, hide the 52px thumbnail on Picks only if the name would drop below 110px. Otherwise keep it.
- Name: 17/600, line-height 22, max 2 lines, `--text`.
- Meta: 14/400 `--text2`, "**31 g** protein · 4 g net carbs · 190 cal". Protein is 600 `--text`.
- Allergen line: 13px, per 6.2.
- Key number, right column, width at least 72px, right-aligned: "38" at 22/700 `--text` tabular. Under it, "g protein per 100 cal" in 13/400 `--text2`, wrapping to 2 lines at 320px. Do not abbreviate. The row's accessible name reads "Rank 1, Condiment Mustard Dijon, 38 grams protein per 100 calories, 30 g protein, 79 calories".
- The chevron goes. The whole row is the button.
- The bookmark is the 44×44 button from 6.2, placed in the text column's trailing slot. Confirm this with the Menu and Picks component owner.
- Over-670 cue: when kcal > 670, add a 13/600 `--warn` on `--warn-soft` chip, radius 6, padding 2 8, with the Lucide `gauge` icon at 14px. Text: "Over 670 cal · ranked lower". It sits on the meta line, so it is not colour-only.
- Row states: `--press` background. No scale on the row.

Header and ranking explanation:
- Large title "Protein Picks". Subline: "Most protein per calorie at Lakeside Lunch. Lower net carbs rank higher."
- A "How ranking works" link (13/600 `--accent-strong`, 44px target, Lucide `info`) opens the existing `picks` sheet. Add two lines to the sheet: "Order uses a score, not only the number shown. Servings over 670 cal rank lower." and "Net carbs: Not an FDA label value."
- Tapping the key number does nothing. The label carries the meaning.

Community "Confirmed ran out" (phase 3):
- Confirmed items are removed from the ranked list. Ranks renumber.
- Below the list, add a group header in uppercase 13/600 `--text2`: "STUDENTS REPORT RAN OUT". Rows there are dimmed to `--text2`, have no rank tile and no key number, and carry the badge "Ran out · 3 confirmations".
- Warned and Disputed items keep their rank and show a `--warn` badge line.
- Votes are never combined with the protein score.

States for the mockup:
1. Default list, with #1 on a solid tile, #2-3 soft, and one over-670 item.
2. Confirmed group below the list.
3. Skeleton: 68px rows with an opacity pulse, 1.2s ease-in-out. Honour `prefers-reduced-motion` by showing a static fill.
4. Empty, "No items qualify at Lakeside Lunch." Action "See the full menu" in `--accent`, with a secondary "Ask the Chef" button.
5. All filtered out: "Your filters hide all foods here." Actions "Clear filters" and "3 filters on".
6. Error: "Menus did not load." with "Try again".
7. Allergen info not loaded (keep the existing copy).

**4. Conflicts for the owner**
- The 28px rank tile with 52px photo and 72px key-number column is tight at 320px. I recommend hiding the photo or tile on Picks only below 340px. Needs owner decision.
- The 670 cue uses `--warn`, a new token. It is not an AGENTS.md conflict, but the chip adds a second visual signal beyond the "rank lower" rule. Owner decision.
- Confirmed items shown in a group below the list means the beef and unverified exclusions still hold, but "Ran out" items stay visible in Picks. The community spec asks for this. No AGENTS.md conflict.
- Data sanity: condiments and drinks at #1 look like a data-quality problem, not a design problem. Suggest a station or category filter outside this spec.

I did not read the mockup file `a-screens-v1.html` closely, only grepped it for Picks. I did not run the skill search scripts.

###### Addendum: skill router check

The router added no change to the recommendation. The Picks report from my previous message stands, with one addition.

Router picks:
- **`state-and-data-fetching`** (applied): its rule that every async screen renders exactly one of loading, error, empty or success. The Picks spec already covers all four, with a skeleton, an error with retry, an empty state with a reason-specific action, and the success list. Two empty variants (nothing qualifies, filters hide everything) and "allergen info not loaded" are kept distinct from loading. The skill's examples are React/Next.js, so I used only the state contract.
- **`impeccable`** (read, nothing new): its hierarchy, empty-state and UX-copy guidance matches what I already recommended. The key number becomes the dominant element, and empty states carry a next action.
- **Discarded:** `google-sheets`, `social-graph-ranker` and `property-listings` are unrelated hits.

I ran one `route` query and two `find` queries ("empty state", "list row"). The router has no skill for ranked lists as such.

## Chef

**Chef tab research (read-only, nothing edited)**

**1. Today vs. approved design, and the gaps**

Today: the four goals are `protein`, `lowcarb`, `lighter`, `tasty` (`CHEF_GOALS`). Shown as "Max protein / Low carb / Lighter / Tasty". "Mix" is a generation mode, not a goal. Each row shows the goal eyebrow, title, "Bowl · 328 cal · 57g net carbs" and a bare teal "118g". Tapping opens a sheet with steps, items with roles and ×servings, and a 4-tile totals grid. States exist for empty, error, nomatch and allergen-hidden. The branch work adds `addChefPlate` and `[data-chef-add-all]`. The design (6.4) wants a labeled stat strip with ink numbers, teal only on the action, and plate limits in the help sheet. Community spec §13 wants a warning on plate items that are Warned, Confirmed or Disputed, but that is phase 3 (not shippable now).

Gaps:
- The "118g" is a bare, teal number with no label.
- The subline mixes cal and net carbs with no limit cue.
- The audit screenshot's "Low carb" plate shows 44g net carbs, which breaks the ≤20 limit. These are probably legacy plates from before `plateLimits`; check before launch.
- There is a dead band of about 480px under the list. The header paragraph is long (3 lines) and the tab title "Chef" doesn't say what the tab does.

**2. Options**

A. **Row-only strip.** Each row keeps its layout, but the right side becomes a stacked "42 / g protein" block. Net carbs and the limit are subtext. It is the smallest change, but it can't hold four labeled stats on a 320px screen.

B. **Plate cards.** Four full cards in the list, each with the goal eyebrow, title and dish pill, a 3-cell labeled strip, the items with role and ×n, and an "Add plate to My Plate" button. Steps stay in the sheet. Nothing is hidden, and the dead space is filled with useful content. It is about 4 × 250px tall, so it scrolls, but the empty band disappears.

C. **Carousel with a goal segmented control.** One card is shown at a time. It has no dead space, but it hides three plates and the swipe is a drag, which needs single-pointer alternatives. It also conflicts with the shared chip row.

**3. Recommended: B, plate cards (build spec)**

- **Header.** Large title "Chef plates" (the tab label stays "Chef"), 34/700. Subline 15 `--text2`, one line: "AI-built dishes from today's menu." The "Help" link goes to the top bar as a 44px "How it works" button.
- **Card.** `--card`, radius 16, padding 16, gap 12 between cards. Tap target is the whole header.
  - Eyebrow: goal name, 12/600 uppercase, `--text2`. A 24px accent-soft pill on the right shows the dish ("Bowl").
  - Title: 20/700 `--text`.
- **Stat strip.** 3 equal cells, 0.5px `--sep` dividers.
  - Number 20/700 tabular `--text`, label 13 `--text2` below.
  - Cells: "612 cal / of 670 cal limit", "42 g / protein", "18 g / net carbs".
  - Limit cue: the plate's own limit, for example Lighter "of 450 cal limit", Low carb "of 20 g net carbs limit".
  - Under the strip, a 12/400 `--muted` note: "Net carbs = carbs − fiber. Not an FDA label value." Only the first card needs it; the help sheet repeats it.
- **Items.** Inset list, 15/400. Name, then the role in `--muted` 13, with "×2" right-aligned. Show 3 items and "+2 more" (44px link).
- **Steps.** Stay in the sheet (existing `.step` with a station 12 label). The card ends with "How to build it" as a 44px chevron row.
- **Action.** Primary "Add plate to My Plate" (existing `.btn.go`, 44px, full width), the only teal fill. After adding, it reads "Added · View My Plate" with `aria-live="polite"`.
- **Motion.** Press `scale(.97)` 100ms. Reduced motion: no scale, 200ms fade.
- **Help sheet.** List all four plate limits as rows. Add: "670 cal is one-third of the 2,000-cal FDA reference. Net carbs: Not an FDA label value." Totals come from the dining hall's data, not the AI.
- **Community warning (phase 3 slot).** Under the affected item: a 13/600 `--warn` #8A4B00 on #FFF1D6 inline strip, radius 10. Text: "Availability update. Students report Chicken Fajita ran out. 3 confirmations · 8 min ago." The plate is not re-planned. Design it now, but it is off until phase 3.
- **States to mock.**
  - Loading: 2 skeleton cards (pulse stops under reduced motion).
  - Empty (`mode none`): "Nothing verified on this menu yet."
  - Nomatch: "No plate fit a goal today", plus an "Open Menu" button.
  - Error/backoff: "Chef is busy. Last plates stay shown; retry runs later." The server keeps the last good plate and retries at 15 min doubling, capped at 6h.
  - Filter-hidden banner: "1 plate hidden by your allergen filter. Cross-contact is still possible."
  - Allergen info not loaded.
- **Wording.** Never write "safe" or "free of". Allergen line on every card: "Check allergens. The AI does not know about you."
- **a11y.** The card is a `<button>` with `aria-label="Max protein: Title, 42 grams protein, 612 of 670 calories"`. Add-to-plate is a separate button. Text contrast ≥4.5:1, targets ≥44px.

**4. Conflicts for the owner**

1. The large title "Chef plates" differs from the tab and design name "Chef" (design doc 6.4 does not specify it). Say yes or no.
2. Showing all four full cards makes the tab taller than the compact rows in the design. Option A fits the design more literally.
3. The community warning cannot go live before community phase 3.
4. Legacy plates that break their limits (the audit's 44g "Low carb" plate) should be regenerated. `goalsVersion_` is currently `'standard-1'`.
5. Base branch (R8): `feat/chef-plate-actions` already has the "Add plate" work. Merge or rebase decision is open.

###### Addendum: skill router check

Router run done. `collectible-card-ui` ranked first but is irrelevant (holo/foil effects), and the other hits were token-card and UI-canvas. I applied `ecc:frontend-design-direction`. It requires a purpose, audience, tone and constraints, plus a trigger, visible feedback and next action for each state.

- **Purpose:** compare four goal plates and add one to My Plate.
- **Audience:** a student on a phone between stations, scanning for protein, calories and net carbs.
- **Tone:** utilitarian and calm.
- **Memorable detail:** each stat carries its limit cue, e.g. "of 670 cal limit".
- **Constraints:** the AGENTS.md light-only iOS look, 320px and 390px widths, no gradients.

It did not change the recommendation. The state table is already covered by the states in section 3:

| State | Trigger | Next action |
|---|---|---|
| Loading | Plates not back yet | Skeleton cards |
| Empty | `mode none` | Open Menu |
| Nomatch | No plate fits a goal | Open Menu |
| Error/backoff | Gemini failure | Last good plates stay shown; retry runs later |

**Router picks:** `collectible-card-ui` (ranked 10.0 and 14.4, rejected as irrelevant), `ecc:frontend-design-direction` (applied), `ecc:source-command-ui-canvas` and `ecc:token-card` (rejected as unrelated).

## My Plate, filters, states and toast

1. **State today and gaps**

- **My Plate:**
  - It already has a sheet with totals, a foods list, a servings `<select>` (0.5–5 in 0.5 steps), a Remove button, Print / Save PDF, Clear plate behind a confirm dialog, and the fixed notes. There is no share action, and the 2026-11-02 spec defers one.
  - The v2 design (7.5) opens it from the bottom-bar plate row or pill.
  - Gaps:
    - Clear uses a blocking confirm dialog, but interface-principles says "prefer undo over confirmation".
    - The servings `<select>` is slow to use.
    - The totals are a plain list, and the grouping needs more work.
- **Filters:** Switch rows, a Meats heading, Preferences, and a "Clear filters" button that stays visible but disabled. Gaps:
  - There is no live result count.
  - The disabled button should be hidden when nothing is active. The brief asks for "Reset shown only when active", but code and the v2 design both say "Clear filters".
  - `--ctl-edge` is missing on the switch.
- **States:**
  - Empty states are bold-title-plus-line. Most have no recovery action, and `errorView` says "Retry".
  - Skeletons still use a gradient shimmer (:161), which the design forbids.
  - Toast is text only, 3.2s, with no action (`toast()` at :1367).
  - Offline shows only a toast, and design 6.10 wants a banner.

2. **Options**

- **A. Minimal.** Keep the select and the confirm dialog. Only add the Undo toast, the filter count and the skeleton pulse. Lowest risk, but the select, the confirm dialog and the totals grouping stay as they are.
- **B. Stepper plus undo (recommended).** Each row gets a −/+ stepper. Clear plate runs immediately and shows an Undo toast. Totals sit in a 2×3 stat grid. Filters get a count footer and a Reset button.
- **C. Swipe-to-delete.** Rows swipe to remove, as in iOS Mail. It is more native, but it needs a drag alternative (WCAG 2.5.7) and risks a conflict with the sheet's drag-down, so it adds the most work.

3. **Recommended spec (Option B)**

*My Plate sheet* (large detent, solid `--bg`)
- Header: "My Plate" at 21/700. Subline at 13 `--muted`: "Lakeside · Dec 15 · Lunch". Done button on the right.
- Stat strip at the top: a 2×3 grid in a `--card` radius-12 group. The label is 13 `--text2` and the value is 22/700 `--text`, tabular-nums. Order: Calories, Protein, Total carbs, Fiber, Net carbs, Fat. Net carbs carries a 12 `--muted` line, "Not an FDA label value". Partial totals say "Partial · 1 item missing protein". Totals are ink, never teal.
- Foods group: rows are 68px minimum.
  - The name is 16/600.
  - The line under it is 13 `--text2`: "Station · Listed serving: 1 cup".
  - The stepper holds 44px `−` and `+` buttons around a 56px value, e.g. "1.5". They use Lucide `minus` and `plus`.
  - The stepper has `role="group"`, and the value has `aria-live="polite"`.
  - `−` at 0.5 is disabled.
  - `+` at 5 is disabled and announces "Limit 5 servings".
  - Remove is a 44px Lucide `trash-2` button, `aria-label="Remove {name}"`, colored `--text2`.
- Footer: a primary Print / Save PDF button (`--accent` fill, 50px, radius 12, white text). Clear plate is a text button in `--beef` on `--bg`.
- Keep the existing notes and the "Temporary on this tab…" line.
- Clear plate empties it at once. The toast reads "Plate cleared · Undo".
- Removing a single food shows "Removed {name} · Undo". This is the toast at the bottom, above the bar.
- Empty: a utensils icon (Lucide `utensils`, 48px, `#AEAEB2`), "Your plate is empty", "Add foods from the menu to see your meal totals.", and the action "Browse the menu". Print is disabled.

*Filters sheet*
- Order: note → Allergens → "Meats" (Pork, Beef) → Preferences.
- Row: 52px minimum, switch 51×31, off-state edge `--ctl-edge`, on-state `--accent`.
- Footer (sticky): a count line, "{n} filters on · {m} foods shown of {t}". When nothing is active it reads "No filters on".
- The Reset button appears only when n > 0, as a 44px text button.
- Wording stays as in AGENTS.md. The allergen note reads "Hides items the dining hall lists with it…", and the disclaimer is unchanged. The sheet never says "safe" or "free of".

*States*
- Skeleton: flat `#E8E8ED` blocks with the same layout as the 68px row. Opacity pulses 1 to .55 over 1.2s ease-in-out infinite. It is static under reduced motion. The region is `aria-busy="true"`.
- Empty states: a 17/600 title, 14 `--text2` body, and a 44px button.
  - "No menu posted for {Hall} {Meal}." → "Try another meal".
  - "Your filters hide all foods here." → "Clear filters", with "3 filters on".
  - Picks empty → "See the full menu".
- Error: "Menus did not load." → "Try again".
- Offline: a `--warn-soft` banner. The text is `--warn` with a Lucide `wifi-off` icon: "You are offline. Showing the last menu loaded at 11:40 a.m." → "Try again".
- Toast:
  - Dark `rgba(30,30,32,.92)`, radius 22, 14/500 white, 44px minimum height, no blur.
  - It sits 12px above the bottom bar.
  - The Undo button is 44px. Its text is `#9EC2FF` (Lake blue tint). Measured: 7.39:1 on the toast over `--bg` (`#2F2F31` after compositing `rgba(30,30,32,.92)` over `#F2F2F7`) and 7.28:1 over white. The contrast test checks it.
  - It enters over 200ms with an 8px rise and exits over 150ms.
  - It stays 6s with Undo and 3.2s without.
  - It uses `role="status"` and `aria-live="polite"`.
  - Under reduced motion it fades only.
- Mockup should show: My Plate with three foods (one partial total), its empty state, the Clear toast, Filters with 2 on and with 0 on, a skeleton, an offline banner, and a filters-hide-all empty state.

4. **Conflicts for the owner**

- Clear plate: the My Plate spec requires confirmation, but interface-principles prefers undo. I recommend Undo. If kept, the confirm dialog stays.
- The brief says "Reset" and AGENTS.md and the design say "Clear filters". I used "Reset" on the sheet and "Clear filters" in the empty states. Pick one label for both.
- The offline banner's "11:40 a.m." needs a saved-at timestamp, which the code does not store today.
- Share is not built, and 2026-11-02 defers it. I left it out.

###### Addendum: skill router check

The earlier report stands. Addendum for the router instruction:

**Router picks:**
- The `route` query for this component surfaced `state-and-data-fetching` as the top relevant hit. It also returned Google Sheets and Notion skills, which I skipped as unrelated.
- A `find` for "empty state toast" returned `state-and-data-fetching` again. It also returned `ecc:motion-patterns`, which is React-only, so I did not apply it.
- A `find` for "stepper" returned nothing relevant.
- I applied only the state quartet from `state-and-data-fetching`. Every fetched screen shows exactly one of loading, error, empty or success. The quartet is already built into section 3:
  - The skeleton has `aria-busy="true"`.
  - The empty state has its recovery button.
  - The error state has "Try again".
  - Loading is distinct from empty.
- I did not apply the skill's React, Next.js or TanStack Query recipes, since the app is vanilla.
- The router does not conflict with the recommendation or change any conflicts for the owner.

