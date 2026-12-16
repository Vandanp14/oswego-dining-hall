# Oswego Dining v2 - Community Menu Accuracy Design

> **Order and status:** see [2026-12-16-v2-roadmap.md](2026-12-16-v2-roadmap.md). It says which step comes next and what is done; this document owns the design detail only.

**Depends on:** `2026-12-11-v2-migration-design.md` (Supabase PostgreSQL, official menu tables, snapshots, scraper). Nothing in this document ships before that migration. The identity model is defined in `2026-12-11-authentication-design.md`.

## 1. Overview

Oswego Dining currently displays published dining hall menus, nutritional information, protein-based rankings and AI-generated meal recommendations.

The primary limitation is that published menus do not always reflect what is actually being served. Dining halls frequently run out of food, substitute items or serve items that are not listed on NetNutrition.

This feature introduces a community-driven availability layer inspired by Yik Yak's voting mechanism, allowing students to collectively maintain more accurate dining hall information.

The objective is to improve real-world menu accuracy without compromising the simplicity, performance or visual consistency of the existing application.

Oswego Dining is an unofficial application. Community reports are not verified by the dining hall or by SUNY Oswego Auxiliary Services.

## 2. Goals

- Reduce discrepancies between published menus and actual food availability.
- Allow students to report unavailable, substituted and unlisted foods.
- Allow students to confirm or dispute existing reports.
- Keep contributors anonymous to other students. Contributing requires a Google sign-in; browsing does not.
- Make the rules for when reports affect Protein Picks and Chef explicit, numeric and testable.
- Preserve historical availability observations for future analysis.
- Maintain the existing zero-cost infrastructure requirement.

## 3. Non-Goals

- Building a social media platform.
- Introducing public user profiles.
- Introducing comments, messaging or followers.
- Building a RAG pipeline.
- Introducing vector databases or embeddings.
- Replacing the existing Gemini Chef functionality.
- Allowing students to edit official nutritional or allergen information.
- Requiring university cooperation for the initial release.
- Redesigning the entire application.
- Letting community reports re-plan Chef plates or change the ranking formula.

## 4. Design Approaches

### Approach A: Inline Community Reporting

Integrate availability indicators and reporting controls directly into existing food rows.

Advantages:

- Reports remain associated with the relevant food.
- No additional navigation.
- Minimal changes to the existing application.
- Students can immediately identify menu discrepancies.

Disadvantages:

- Excessive voting controls could clutter food lists.
- Less convenient for reviewing all recent changes.

### Approach B: Dedicated Community Tab

Introduce a separate Live tab containing reports organized by dining hall and meal.

Advantages:

- Dedicated space for community activity.
- Easier to browse recent reports.

Disadvantages:

- Introduces another primary navigation destination.
- Separates community information from the actual menu.
- Requires additional interaction from users.
- May appear empty during periods of low participation.

### Approach C: Contextual Hybrid

Integrate availability indicators into food rows while providing a contextual menu updates sheet containing recent reports.

Advantages:

- Preserves the existing three-tab navigation.
- Keeps availability information close to the relevant food.
- Provides a dedicated space for reviewing and voting on reports.
- Avoids turning the application into a social media feed.

### Recommended Approach

Approach C.

Preserve Menu, Picks and Chef as the primary navigation destinations.

Introduce community functionality through contextual indicators, food detail views and a menu updates bottom sheet.

A dedicated Live tab may be reconsidered if actual community activity justifies it.

## 5. Existing Design System

Preserve the visual language demonstrated by the existing Menu and Protein Picks interfaces. The application is light-only (iOS-native look, per `AGENTS.md`). Community features add no dark theme.

Existing characteristics include:

- Light neutral page backgrounds.
- White grouped food cards.
- Teal primary accent color.
- Rounded segmented controls.
- Rounded meal and category selectors.
- Compact nutritional summaries.
- Muted secondary text.
- Existing allergen and dietary indicators.
- Chevron-based food detail navigation.
- Floating three-tab bottom navigation.

New functionality should reuse existing components and design tokens wherever possible.

Do not introduce a separate visual identity for community features.

Avoid unnecessary badges, persistent voting controls, large banners and additional card nesting.

No emoji and no gradients. Icons come from Lucide or Tabler and are added to `THIRD_PARTY_NOTICES.md`.

## 6. Menu Screen Design

### 6.1 Existing Structure

Preserve the current Menu screen structure:

1. Page title and Help.
2. Dining hall selector.
3. Meal selector.
4. Service date and meal hours.
5. Filters.
6. Date selection and search.
7. Food category selector.
8. Grouped food items.
9. Floating bottom navigation.

### 6.2 Community Updates Entry Point

Introduce a compact contextual entry point near the service date or menu controls.

Example:

    Fri, Dec 11 · 10:30 AM–2:30 PM

    3 student updates                       View >

Only display the updates count when relevant reports exist for the selected dining hall, date and meal. "Relevant" means a report in state Reported, Warned, Confirmed, Disputed or Aging (section 11).

When no reports exist, avoid displaying an unnecessary empty banner.

Reporting entry points, all labeled "Report a change":

- The button in the food detail Availability section.
- The same button at the top of the Menu updates sheet, which also offers "Report an unlisted food".

There is no separate "menu actions" surface.

### 6.3 Default Food Row

Food items without community observations should retain their existing appearance.

    Chicken Fajita                         >
    26g protein · 5g net carbs · 310 cal
    8.4g protein per 100 cal
    [Existing dietary indicators]

Do not add an "Unverified" badge to every food item.

The absence of a report means availability is unknown, not confirmed.

### 6.4 Food Row With Availability Report

When a relevant report exists, add one compact status line beneath the existing food information. Wording follows the resolved state:

| Resolved state | Row text |
|---|---|
| Reported (1 report, under the warn threshold) | Student reported ran out · 8 min ago |
| Warned | Students report ran out · 2 confirmations · 8 min ago |
| Confirmed | Students report ran out · 3 confirmations · 8 min ago |
| Disputed | Students disagree on availability |

    Chicken Fajita                         >
    26g protein · 5g net carbs · 310 cal
    8.4g protein per 100 cal
    [Existing dietary indicators]

    Students report ran out · 3 confirmations · 8 min ago

Use restrained visual styling.

Do not remove the original nutritional information or overwrite the official food name.

### 6.5 Food Row With Substitution

Example:

    Chicken Fajita                         >
    26g protein · 5g net carbs · 310 cal
    8.4g protein per 100 cal

    Students report it was replaced with Chicken Tenders
    3 confirmations · 8 min ago

The original food remains identifiable.

The replacement must be clearly distinguished from the published food.

Do not imply that the original food's nutrition applies to the replacement.

"Confirmations" always means the verified-Oswego confirmation count defined in section 9.2.

### 6.6 Unlisted and Free-Text Foods

When students report an item that does not exist on the official menu, display it in a separate contextual group.

    ADDED BY STUDENTS

    Chicken Tenders
    Reported at the entree station
    3 confirmations · 12 min ago
    Added by students. Not on the dining hall menu. No allergen or nutrition info.

**Owner decision (recorded 2026-12-15): community-added foods are not hidden by allergen filters.** Instead, every row, detail view and updates-sheet entry for such an item shows the note "Added by students. Not on the dining hall menu. No allergen or nutrition info." at all times. The note is always visible: it is never collapsed, never behind a tap, and not dismissible.

Rules:

- A free-text entry never inherits nutrition, ingredients or allergens from any official item automatically.
- A student may explicitly link an entry to an official or previously seen item ("This is the same as..."). The link search runs over the menu history kept in Supabase (section 19), so it can match items from earlier dates and other halls.
- When linked, show the linked item's data labeled with its source, for example "Data from Chicken Tenders, Cooper, last seen Nov 18" followed by "Linked by a student. May not match what is served today." The unlinked note is replaced only by this labeled text, never by an unlabeled value.
- Copy never uses "safe", "allergen-free" or "free of", per `AGENTS.md`. Absence reads "No allergen or nutrition info."
- Community-added items stay out of Picks and Chef, like beef and unverified-ingredient items. They remain visible in the Menu tab and the updates sheet.
- Decided (owner, 2026-12-15): while any allergen filter is active, the note adds the extra line "Your allergen filter does not apply to this item."

Do not assign nutritional values unless the student has explicitly linked an item as above.

## 7. Food Detail Design

Use the existing food detail interaction as the primary location for reporting and voting.

Add an Availability section below the existing food information.

Example:

    AVAILABILITY

    Students report it was replaced with Chicken Tenders
    Reported 8 minutes ago · 3 confirmations · 1 dispute

    [icon] Matches what I see      [icon] Doesn't match      net 2

    Report a change

Vote controls are icons with visible text labels, not bare arrows. Each control is at least 44 by 44 px, has text and icon contrast of at least 4.5:1, and shows its selected state with a filled icon, bold label and `aria-pressed`, not color alone. No emoji.

Signed-out users who tap a vote or "Report a change" see the sign-in sheet (authentication doc, section 4) and return to the same control afterward.

The existing food detail interface should continue displaying:

- Nutrition.
- Serving size.
- Ingredients.
- Allergen information.
- Dietary indicators.
- Existing plate-related functionality.

Community controls must not interfere with these existing features.

## 8. Reporting Interaction

### 8.1 Report Sheet

Selecting "Report a change" opens a compact bottom sheet.

Example:

    Report a change

    Chicken Fajita
    Cooper · Lunch

    ○ Ran out
    ○ Not being served
    ○ Replaced with something else
    ○ Back in stock          (shown only if students reported it unavailable or replaced)

    [Submit report]

There is no plain "Available" option. A report of "available" would read as an availability guarantee. "Back in stock" exists only to correct an earlier unavailable or replaced report, and it is shown as "Students report it is back" (section 11).

If the user selects a replacement, reveal a food search or short text input.

    What are they serving instead?

    [Search or enter food name]

    [Submit report]

The selected dining hall, service date, meal and food should be automatically populated from the current context.

Do not require students to re-enter information the application already knows.

### 8.2 Unlisted Food Reporting

Provide a separate action within the menu updates sheet:

    + Report an unlisted food

Allow the student to specify:

- Food name (60 characters maximum).
- Station or category, if known.
- Optionally, a link to an official or previously seen item (section 6.6).

Automatically associate the report with the selected dining hall and active meal.

### 8.3 Duplicate Prevention

Before creating a report, check for equivalent active reports. Two reports are equivalent when they have the same dining hall, service date, meal, menu item (or normalized free-text name) and report type, and the existing one is not Stale or Expired.

If an equivalent report already exists, offer the user the opportunity to confirm it instead of creating another report.

Example:

    Someone already reported this change.

    Chicken Fajita replaced with Chicken Tenders

    3 confirmations

    [Confirm report]

This consolidates community observations and reduces duplicate information.

### 8.4 Reporting Restrictions

Allow live reports only for the currently active meal period.

Past and upcoming menus remain browsable, but should not accept live availability reports.

Use the existing service-day and dining schedule logic when determining the applicable meal period. The service day rolls over at 3:00 a.m. America/New_York.

## 9. Community Voting Design

Votes arrive in phase 2 of the rollout (section 23). Phase 1 has reports only.

### 9.1 Voting Semantics

Use familiar up and down controls inspired by Yik Yak.

However, votes represent factual agreement rather than popularity.

- Up, labeled "Matches what I see": This matches what I am currently observing.
- Down, labeled "Doesn't match": This does not match what I am currently observing.

Explain this distinction through the labels and a short first-use explanation.

### 9.2 Counts, Defined Precisely

Two different numbers exist. They are never interchanged in copy.

- **Confirmations** (C): the number of distinct verified-Oswego accounts that currently affirm a report, counting the report's author once if verified, within the fresh window (section 11.3). "Disputes" (D) is the same for down votes. Only C and D drive thresholds, states, Picks and Chef. All user-facing text that says "confirmations" or "disputes" uses these.
- **Net votes**: up votes minus down votes from all signed-in accounts, verified or not, shown only between the two vote controls as a small number. It never affects state, ranking or warnings.

A verified-Oswego account is one whose Google ID token had `email_verified` true and `hd` equal to `oswego.edu`. Anyone with an oswego.edu account (students, staff and alumni alike) counts toward thresholds (owner decision, 2026-12-15). It is recorded by a database trigger (section 16.1). Other signed-in accounts may report and vote. Their votes count toward net votes only.

### 9.3 Voting Behavior

- One active vote per account per report.
- Selecting the same vote again withdraws it.
- Selecting the opposite vote changes it.
- Update the interface optimistically.
- Roll back the displayed vote and show a message if the server rejects the operation.
- Prevent voting on expired reports.
- Prevent clients from directly modifying vote totals.
- A report's author cannot vote on their own report; the author already counts as one confirmation if verified.

### 9.4 Conflicting Observations

A downvote does not necessarily mean the original report was false.

Food availability may have changed since the original observation.

Example:

- 5:00 PM: Wings reportedly unavailable.
- 5:15 PM: Wings reportedly replaced with tenders.
- 5:40 PM: Wings reportedly restocked.

Preserve these observations independently. Overlaps are resolved by the state machine in section 11.4, not by whichever report has the most votes.

## 10. Community Updates Sheet

The community updates entry point opens a bottom sheet scoped to the selected dining hall and meal.

Example:

    Menu updates

    Cooper · Lunch

    [Report a change]   [Report an unlisted food]

    RECENT CHANGES

    Chicken Fajita
    Students report it was replaced with Chicken Tenders
    3 confirmations · 8 min ago        [icon] [icon]  net 2

    Balsamic Grilled Chicken
    Students report ran out
    2 confirmations · 12 min ago       [icon] [icon]  net 1

    ADDED BY STUDENTS

    Tomato Soup
    1 confirmation · 3 min ago
    Added by students. Not on the dining hall menu. No allergen or nutrition info.

    Report this item

Each community entry has a "Report this item" control (abuse flag, section 16.3).

Sort primarily by recent relevant activity rather than total popularity.

Disputed reports should remain accessible but must be clearly identified.

The sheet should provide a concise overview without introducing comments, profiles or unrelated content.

## 11. Availability States and Resolution

### 11.1 Terms

- **Claim**: what a set of equivalent reports asserts about one menu item in one meal: Unavailable ("Ran out" or "Not being served"), Substituted (with a target), or Back in stock.
- **Independent**: a confirmation or dispute counts as independent when it comes from a distinct verified-Oswego account, that account is not the claim's author (the author counts once separately), and the account was created at least 24 hours before the vote.
- **Sufficient evidence**: the Confirmed threshold in section 11.3.
- **Meaningful state change**: a change of an item's resolved state across any threshold in section 11.3 (for example Reported to Warned, Warned to Confirmed, Confirmed to Disputed, Confirmed to Stale). Vote count changes that do not cross a threshold are not meaningful.

### 11.2 States

| State | Meaning |
|---|---|
| Unknown | No relevant community observation |
| Reported | Fewer than 2 confirmations, and any claim that matches no other state; display only |
| Warned | 2 confirmations at agreement of 75% or more |
| Confirmed | Sufficient evidence (3 confirmations at agreement of 75% or more) |
| Disputed | Meaningful conflict (C of 2 or more and D of 2 or more, agreement above 25% and below 75%) |
| Not supported | 3 or more disputes at disagreement of 75% or more; no effect, shown only in the updates sheet |
| Aging | Last counted action 30 to 60 minutes ago; display only |
| Stale | Last counted action more than 60 minutes ago |
| Expired | Relevant meal period has ended |

"Reported available" is not a state. The only availability-positive claim is Back in stock, and it exists only to supersede an earlier Unavailable or Substituted claim. An item with no community observation shows nothing, never "available".

Community confirmed status must not be presented as official verification. Display "students" wording (section 20), never "confirmed available".

### 11.3 Default Values (single source of truth)

| Parameter | Default |
|---|---|
| Verified-Oswego account | Google `email_verified` true and `hd` equal to `oswego.edu` |
| Minimum account age for a vote to count | 24 hours |
| Confirmations (C), disputes (D) | Distinct independent verified-Oswego accounts, within the fresh window |
| Agreement ratio | C / (C + D); 1 when D is 0 |
| Fresh window | 30 minutes after each counted action (report by a verified author, confirmation, or dispute) |
| Aging | 30 to 60 minutes after the last counted action |
| Stale | More than 60 minutes after the last counted action |
| Expiry | Service end of the applicable meal at that hall, from the existing hours logic |
| Warn threshold | C of 2 or more and agreement of 75% or more |
| Confirmed (exclude) threshold | C of 3 or more and agreement of 75% or more |
| Back in stock downgrade | C of 2 or more on a Back in stock claim moves a Confirmed Unavailable claim to Disputed |
| Back in stock clear | C of 3 or more and agreement of 75% or more clears the Unavailable claim |
| Not supported | D of 3 or more and disagreement of 75% or more |
| Rate limits | Section 16.2 |
| Retention | Section 19 |

A single report, from anyone, never reaches Warned. Reports and votes from accounts that are not verified-Oswego are stored and shown as Reported with a lower row emphasis, but add 0 to C and D.

The thresholds, freshness windows and rate limits in this section and section 16.2 are approved by the owner (decided 2026-12-15). They are initial design defaults, not validated accuracy thresholds. They live in one configuration table, not in client code, and change without a client release.

### 11.4 Resolution State Machine

Resolution runs per menu item per meal, on the server, whenever a report or vote changes or a timer boundary (30 min, 60 min, meal end) passes.

1. For each claim on the item, compute C, D and agreement over the fresh window.
2. Assign each claim a state from 11.2.
3. Order the claims by the time each reached its current state (`reached_at`).
4. Resolved state of the item:
   - If any claim is Confirmed, the Confirmed claim with the latest `reached_at` wins. Earlier Confirmed claims are superseded, each logged as an availability event.
   - Else if any claim is Warned, the latest Warned claim wins.
   - Else if Disputed claims exist, the item is Disputed.
   - Else if any claim is Reported, the item shows Reported.
   - Else Unknown.
5. Unavailable and Substituted on the same item are compatible. A Substituted claim at Confirmed supersedes an Unavailable claim for display (it implies the original is gone). Both have the same Picks effect.
6. Back in stock on a Confirmed Unavailable or Substituted item: at the downgrade threshold (C of 2) the item becomes Disputed, not removed. At the clear threshold (C of 3 and agreement 75% or more), the earlier claim is superseded and the item returns to Unknown.
7. Unavailable after Back in stock restarts evaluation: a new Unavailable claim must itself reach Warned or Confirmed. Earlier votes on superseded claims do not carry over.
8. At 30 minutes without a counted action the claim stops affecting Picks and Chef (Aging). At 60 minutes it is Stale. At meal end it is Expired. Expired and Stale claims never affect any other meal or day.

Example (wings): 5:00 PM Unavailable reaches Confirmed. 5:15 PM Substituted (tenders) reaches Warned; the item stays Confirmed Unavailable because Warned does not supersede Confirmed. At 5:20 PM the Substituted claim reaches Confirmed; it supersedes the Unavailable claim and shows the substitution. At 5:40 PM Back in stock reaches C of 2; the item becomes Disputed and returns to Picks with a warning. At 5:44 PM it reaches C of 3; the item returns to Unknown.

## 12. Protein Picks Integration

Preserve the existing Protein Picks screen, ranking indicators, nutritional summaries and dietary filters.

Community availability influences recommendation eligibility separately from nutritional scoring. The effect is applied as a filter and warning layer around the output of `rankItems` in `src/Rank.js`, in the same place as the beef and missing-ingredient exclusions. The score formula is untouched.

### Example

Original ranking:

    1. Balsamic Grilled Chicken
    2. Chicken Fajita
    3. Deli Turkey

If Balsamic Grilled Chicken reaches Confirmed Unavailable (3 confirmations, agreement 75% or more, within 30 minutes):

    1. Chicken Fajita
    2. Deli Turkey
    3. Diced Chicken Breast

    STUDENTS REPORT RAN OUT

    Balsamic Grilled Chicken
    3 confirmations

Rules, by state:

| State | Picks effect |
|---|---|
| Unknown, Reported (including any single report) | None. No warning, no hiding. |
| Warned | A warning line on the item's Picks row. Rank unchanged. |
| Confirmed, within 30 minutes of the last counted action | Removed from the ranked list; shown in the "Students report ran out" group below it. |
| Disputed | A warning line. Rank unchanged. |
| Not supported, Aging, Stale, Expired | None. |

- Unverified replacement foods and free-text foods never enter nutrition-based rankings.
- Do not combine community vote counts with protein ranking.
- Picks effects begin in phase 3 of the rollout (section 23).

## 13. Chef Integration

Retain the existing Gemini-powered Chef feature unchanged. Chef plate limits stay fixed in `CONFIG.chef.plateLimits` in `src/Config.js` and are never changed by community data.

First release behavior (phase 3):

- Chef generation, validation and the existing nutrition, dietary and allergen rules are not touched by community reports or votes.
- If a plate shown in Chef contains an item that is Warned, Confirmed or Disputed, show a warning on that item.

Example:

    Availability update

    Students report Chicken Fajita ran out. 3 confirmations · 8 min ago.

- The plate is not re-planned, regenerated or re-validated from votes. Totals and limits stay as generated.
- No Gemini request is made because of a report or vote.

Future, not in the first release: availability-aware plans and a "View alternatives" action that builds a replacement plate from the remaining eligible items. These need their own design and the participation gate in section 23.

## 14. Data Architecture

The official menu pipeline and community pipeline must remain independent.

```mermaid
flowchart TD
    NN[NetNutrition] --> SCRAPER[Scheduled Node.js Scraper]
    SCRAPER --> OFFICIAL[(Official Menu Tables)]

    STUDENT[Student] --> PWA[Existing Vercel PWA]
    PWA --> AUTH[Google Sign-In via Supabase Auth]
    AUTH --> RPC[Secure Database Functions]
    RPC --> COMMUNITY[(Reports and Votes)]

    OFFICIAL --> SNAPSHOT[Cached Menu Snapshots]
    COMMUNITY --> AVAILABILITY[Availability Resolution]

    SNAPSHOT --> MERGE[Menu Presentation]
    AVAILABILITY --> MERGE

    MERGE --> MENU[Menu]
    MERGE --> PICKS[Protein Picks]
    MERGE --> CHEF[Chef warnings]

    AVAILABILITY --> HISTORY[Availability Events]
    HISTORY --> ANALYTICS[Dining Reliability Analytics]
```

Both pipelines use the same Supabase PostgreSQL database.

No additional database provider is required.

## 15. Conceptual Data Model

### Existing Official Data

Preserve the previously proposed entities:

- Dining halls.
- Menus.
- Menu items.
- Food items.
- Food versions.
- Nutrition and ingredients.
- Scrape runs.
- Published snapshots.

### Community Reports

Store:

- Report ID.
- Menu item reference, when applicable.
- Dining hall reference.
- Service date.
- Meal period.
- Station or category.
- Report type.
- Replacement food reference, if applicable.
- Reported food name, if applicable (60 characters maximum).
- Linked official or historical food version reference, if the student linked one.
- Author user ID (nullable; set to null on account deletion).
- Author credibility flag at submission (verified-Oswego or not).
- Observation timestamp.
- Creation timestamp.
- Expiration timestamp.
- Moderation state: visible, auto_hidden or removed.

### Report Votes

Store:

- Report reference.
- Voter user ID (nullable; set to null on account deletion).
- Counts-toward-threshold flag, set by the database from the voter's verified status and account age at vote time, never by the client.
- Vote direction.
- Creation timestamp.
- Most recent update timestamp.

Enforce a unique constraint on report and voter user ID. Rows with a null voter ID are exempt.

### Event Model (single definition)

Two event tables exist, with separate purposes. Neither is a substitute for the other.

| Table | Purpose | Holds a user reference | Defined in |
|---|---|---|---|
| `availability_events` | Derived history of an item's resolved state | Never | This document |
| `product_events` | First-party product interaction analytics | Pseudonymous only, while within its retention | Authentication document, section 7 |

`availability_events` stores meaningful state changes only (section 11.1): item reference, hall, service date, meal, previous state, new state, claim type, supporting claim IDs, C, D, timestamp. Examples: Unavailable reached Confirmed, replacement reported, Back in stock downgraded a claim, claim expired. It supports historical analysis without retaining individual votes.

Retention for both tables, reports, votes, menu history and profiles is defined once, in section 19. The authentication document refers to that table.

### Resolved Availability

Expose a derived availability representation containing:

- Menu item reference.
- Current resolved state.
- Supporting report references.
- Confirmation count (C).
- Dispute count (D).
- Last counted action.
- Expiration time.

Initially implement this using database queries or views.

Introduce materialized or cached representations only if measured performance requires them. "Measured" means the p95 time of the resolved-availability query for one hall and meal exceeds 300 ms on the free tier.

## 16. Identity, Credibility and Abuse Prevention

### 16.1 Identity and Credibility

The only identity model is Google sign-in through Supabase Auth (authentication document). Browsing stays sign-in-free. Reporting and voting require sign-in.

Contributors are anonymous to other students: public queries never return author or voter IDs, names or emails. They are not anonymous to the application, which holds an authenticated user ID for accountability.

Only verified-Oswego accounts count toward thresholds (section 9.2). Other Google accounts may report and vote under tighter limits.

Verification is computed in a database trigger on `auth.identities` (insert and update, provider `google`). It reads `email_verified` and `hd` from `identity_data`, the provider-supplied claims. It never reads `raw_user_meta_data`, which users can write. The result is stored as a flag in the profile, written only by the trigger.

Accounts in the `oswego.edu` domain can belong to staff and alumni as well as students. Decided (owner, 2026-12-15): all of them count toward thresholds.

### 16.2 Rate Limits and Required Protections

Limits are enforced in the database functions, per account.

| Limit | Verified-Oswego | Other accounts, or account under 24 hours old |
|---|---|---|
| New reports per meal period | 6 | 2 |
| Reports per item per meal | 1 | 1 |
| Unlisted foods per meal | 2 | 1 |
| Votes per meal period | 40 | 20 |
| Abuse flags per day | 10 | 10 |
| Minimum time between any two writes | 5 seconds | 5 seconds |

Required protections:

- Row Level Security.
- Server-side input validation.
- Transactional vote operations.
- CAPTCHA or equivalent on sign-in if abuse appears.
- Duplicate report detection.
- Free text limited to 60 characters and rendered as plain text.
- Administrative moderation controls.

Three removed reports within 30 days suspend that account's reporting for 7 days. This is internal and not shown to other students.

Google accounts reduce, but do not eliminate, duplicate identities and coordinated manipulation.

### 16.3 Moderation

- Moderation owner: the project owner (contact address in the About sheet).
- Every community-authored text, in rows, detail views and the updates sheet, has a "Report this item" control.
- Three flags from distinct accounts set the item to `auto_hidden` pending review. A hidden item shows "Hidden pending review" only to its author.
- Response expectation: harmful or offensive content reviewed within 24 hours, other flags within 72 hours. These are targets, not guarantees. They appear in the About sheet.
- Moderation actions and history are internal. They are not shown in public queries or to contributors, other than a notice to the affected author that an item was removed.

### 16.4 Account Deletion

When an account is deleted:

- `user_id` on that account's reports and votes is set to null. The rows and aggregate counts remain.
- The profile and contributor statistics are deleted.
- `product_events` rows tied to the account lose their user reference, or are deleted.
- `availability_events` are unaffected, since they never held a user reference.

Reports can be removed on request through the contact address.

## 17. Performance Design

The existing application must remain fast.

Official menus should continue loading from cached JSON snapshots.

Community information should be retrieved separately as a small, scoped payload.

Retrieve community information only for the relevant:

- Dining hall.
- Service date.
- Meal period.

Do not download all historical reports during normal menu browsing.

Do not regenerate official snapshots after community votes.

Do not block official menu rendering while community data loads.

### Live Update Strategy

Start with:

- Refresh when the user changes dining hall or meal.
- Refresh when the application returns to the foreground.
- Refresh after submitting a report or vote.
- Lightweight periodic polling every 60 seconds during active meal browsing.

Use Supabase Realtime only if polling proves insufficient or less efficient.

Suspend polling when the application is in the background.

Adjust the interval based on observed usage and free-tier capacity.

## 18. Offline and Failure Behavior

The existing PWA should remain useful when community services are unavailable.

If official menu data is cached but community data cannot be retrieved:

- Display the cached official menu.
- Indicate that live availability updates are unavailable.
- Do not present stale community information as current.
- Do not silently accept failed reports or votes.
- Preserve existing offline browsing functionality.

Community functionality must not become a dependency for basic menu browsing.

## 19. Historical Data, Retention and Analytics

### 19.1 Retention (single source of truth)

This table governs all community and identity data. The authentication document refers to it and does not restate values.

| Data | Retention |
|---|---|
| Official menu, food versions, nutrition and menu-item history | Kept indefinitely in Supabase, so community items can be matched to earlier official items. The migration document's storage thresholds (70/85/95%) still apply, and history is the first optional data to be thinned. Current menu data is never deleted |
| `community_reports` (text, type, moderation state) | 180 days, then deleted. Final counts are already in `availability_events` |
| `report_votes` (with user ID) | 30 days after the meal ends, then deleted. Final counts are stored on the report first |
| `availability_events` | 180 days of detail, then rolled up to daily per-item aggregates kept indefinitely |
| `product_events` (pseudonymous user reference) | 90 days, then the user reference is dropped and rows roll up to daily aggregates kept for 24 months |
| Contributor statistics (counters only, derived before votes are deleted) | While the account exists |
| Moderation records | 12 months after resolution |
| Profiles | Until deletion, or 24 months of inactivity |

These are initial defaults. They change by configuration, and the owner re-reviews them at each storage threshold.

### 19.2 Analytics

Potential analytics:

- Frequently reported substitutions.
- Foods commonly reported unavailable.
- Time-of-day availability patterns.
- Report confirmation and dispute rates.
- Restocking frequency.
- Dining hall-specific discrepancy patterns.
- Recurring menu cycles.
- Chef plates that showed an availability warning.

Do not treat report counts alone as actual menu accuracy measurements.

Differences in student participation can produce misleading comparisons.

Preserve observation coverage and sample counts alongside calculated statistics.

No RAG, vector search or additional AI infrastructure is required for these analytics.

## 20. Privacy, Food Safety and Disclaimers

Community observations must remain clearly distinguishable from official information.

Use terminology such as:

- Student reported.
- Students report.
- Confirmations (as defined in 9.2).
- Published menu.
- Added by students.

Avoid terminology such as:

- Guaranteed available.
- Officially confirmed.
- Safe, allergen-free or free of anything.
- Verified ingredients.
- Reported available.

Required disclaimer, shown in the updates sheet, the first-use explanation and the About sheet: "Oswego Dining is unofficial. Student reports are not verified by the dining hall or SUNY Oswego Auxiliary Services."

Never allow community voting to establish allergen safety. Community-added foods follow the owner decision in section 6.6.

Preserve the existing conservative handling of unknown ingredients, allergens and dietary restrictions.

Historical analytics should not expose individual contributor identities.

FERPA does not apply, because the application is not run by the university and holds no education records. The privacy copy must not claim FERPA coverage or compliance. Some users may be under 18. Collect the minimum, show no ads, sell nothing, and keep the privacy notice in plain language.

## 21. Accessibility

Maintain the existing application's accessibility standards (WCAG 2.1 AA).

New controls must support:

- Screen readers.
- Keyboard navigation.
- Vote buttons that have a visible text label and an accessible name ("Matches what I see", "Doesn't match") and expose `aria-pressed`.
- Touch targets of at least 44 by 44 px.
- Visible focus states.
- Text-based status descriptions.
- Text and icon contrast of at least 4.5:1.
- Reduced-motion preferences.
- The existing light-only theme.

Voting controls must not interfere with opening a food detail view.

Bottom sheets must provide appropriate focus management and dismissal behavior.

## 22. Infrastructure Constraints

Continue using the previously proposed stack:

| Component | Technology |
|---|---|
| Frontend | Existing HTML, CSS and JavaScript PWA |
| Hosting | Vercel Hobby |
| Scraper | Node.js, TypeScript, Cheerio and Undici |
| Scheduling | GitHub Actions |
| Database | Supabase PostgreSQL Free |
| ORM | Drizzle |
| Authentication | Google OAuth through Supabase Auth |
| Authorization | PostgreSQL Row Level Security |
| Community operations | PostgreSQL RPC |
| Live updates | Lightweight polling initially |
| Optional live transport | Supabase Realtime |
| Analytics | PostgreSQL and TypeScript |
| Chef | Existing Gemini integration |

Target recurring infrastructure cost: $0.

Verify current free-tier limits and acceptable-use policies before deployment.

Do not enable paid usage or introduce additional paid infrastructure.

Community features must degrade gracefully when service limits are approached.

## 23. Phased Rollout and Scope

Participation starts at zero. Each phase ships only when the previous phase's gate is met.

### Phase 1: Minimal reports (no votes, no Picks effect)

- Google sign-in (authentication document).
- "Ran out" and "Not being served" reports from the food detail "Report a change" button, for the active meal.
- A single status line on the food row: "Student reported ran out · N min ago". Reports from the same account on the same item and meal are merged.
- Report expiration at meal end, rate limits, abuse flag, moderation, account deletion.
- No votes, no substitutions, no unlisted foods, no updates sheet, no effect on Picks or Chef.
- Historical observation retention (section 19).

Gate to phase 2: in the most recent 14 days, at least 20 distinct verified-Oswego reporters and at least 30 reports per week, with no unresolved harmful-content flag older than 72 hours.

### Phase 2: Votes and richer reports

- Up and down votes, confirmations and disputes (sections 9 and 11), duplicate consolidation, substitution and unlisted-food reports, Back in stock, the Menu updates sheet.
- States up to Warned and Confirmed are computed and displayed on Menu rows only. Still no effect on Picks or Chef.

Gate to phase 3: in the most recent 14 days, at least 100 votes from at least 25 distinct verified-Oswego accounts, and a manual audit of at least 20 Confirmed reports with at least 85% matching what the owner or other observers saw.

### Phase 3: Picks and Chef effects

- Picks warnings and exclusion (section 12).
- Chef warnings on a plate item (section 13). No Chef re-planning.

### Later, not designed here

- Availability-aware Chef plans and "View alternatives".
- More detailed reliability analytics.
- Optional Supabase Realtime.
- Staff reporting capabilities.
- Statistical availability forecasting.

Do not start later items until phase 3 shows sustained participation.

## 24. Success Criteria

Each criterion is observable and has a pass condition.

- Reporting: from a food row, a signed-in student reaches a submitted report in 3 taps or fewer. In a test with 5 students the median time is 10 seconds or less.
- After sign-in interrupts a report or vote, the student returns to the same sheet or control (automated end-to-end test).
- Duplicates: submitting an equivalent report creates no new row and shows the confirm prompt (automated test).
- Relevant reports appear on the affected food row within one polling interval, 60 seconds or less.
- Layout: at 390 by 844 and 320 by 568, the Menu with zero community data is pixel-identical to the pre-feature layout, and a row with a report adds exactly one status line.
- Expiry: after a meal's end time, no claim from that meal affects any state or ranking (automated test with a fixed clock).
- Thresholds: a test matrix covers section 11.4, including the wings example, and one report never changes Picks output (automated test).
- Allergen and nutrition fields of official items are byte-identical before and after community activity (automated test).
- Community-added items always show the section 6.6 note and never any "safe", "allergen-free" or "free of" text (copy test).
- Failure: with community requests blocked, the cached official menu renders and a "live updates unavailable" message shows within 3 seconds.
- Accessibility: all vote and report controls pass the 44 px target and 4.5:1 contrast checks and are operable by keyboard and VoiceOver.
- Historical data: after 30 days, the menu history has a row set for each scrape day, with no gap longer than 1 day.
- Free tier: database size stays under 70% of the free allowance at 90 days after launch, and no paid usage is enabled.

## 25. Open Design Decisions

The following remain configurable or open:

- Confirm that SUNY Oswego's Google Workspace admin allows third-party OAuth apps for `oswego.edu` accounts. If it blocks them, verified-Oswego credibility cannot work and this design needs a rethink before phase 1.
- Google OAuth consent screen requirements: a privacy policy URL, a homepage and a verified domain. While the consent screen is in Testing mode, the app is capped at 100 test users, so production publishing is needed before launch.
- Confirm that the Supabase Google provider stores `hd` in `auth.identities.identity_data`. If it does not, decide an equivalent verified signal before building the trigger.
- Whether allergen filters should act on data from a linked item (section 6.6). Default for now: not hidden, data shown labeled.
- Exact placement of the community updates entry point.
- Exact visual treatment of availability indicators.
- Polling frequency.
- Whether sufficient community activity eventually justifies a dedicated Live tab.
- A new ADR is required for the move to accounts (authentication document, section 12.2).

Decided by the owner on 2026-12-15 (no longer open): the extra line "Your allergen filter does not apply to this item." shows on community-added foods while any allergen filter is active (section 6.6); the thresholds, freshness windows and rate limits in sections 11.3 and 16.2 are approved; any oswego.edu account (students, staff and alumni) counts toward thresholds.

Tune values using observed usage rather than additional upfront complexity.

## 26. Final Design Principle

Oswego Dining should remain a dining application, not become a social media application.

Community participation exists to improve the accuracy of the menu and help students decide where and what to eat.

Preserve the existing visual identity, navigation, nutritional functionality and performance.

Introduce the smallest community layer capable of solving the real-world menu accuracy problem.
