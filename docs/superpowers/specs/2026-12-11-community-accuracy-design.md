# Oswego Dining v2 - Community Menu Accuracy Design

## 1. Overview

Oswego Dining currently displays published dining hall menus, nutritional information, protein-based rankings and AI-generated meal recommendations.

The primary limitation is that published menus do not always reflect what is actually being served. Dining halls frequently run out of food, substitute items or serve items that are not listed on NetNutrition.

This feature introduces a community-driven availability layer inspired by Yik Yak's voting mechanism, allowing students to collectively maintain more accurate dining hall information.

The objective is to improve real-world menu accuracy without compromising the simplicity, performance or visual consistency of the existing application.

## 2. Goals

- Reduce discrepancies between published menus and actual food availability.
- Allow students to report unavailable, substituted and unlisted foods.
- Allow students to confirm or dispute existing reports.
- Make community participation anonymous and frictionless.
- Improve the reliability of Protein Picks and Chef recommendations.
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

Preserve the visual language demonstrated by the existing Menu and Protein Picks interfaces.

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

    3 community updates                     View >

Only display the updates count when relevant reports exist for the selected dining hall, date and meal.

When no reports exist, avoid displaying an unnecessary empty banner.

A reporting entry point must remain accessible through food details and the menu actions.

### 6.3 Default Food Row

Food items without community observations should retain their existing appearance.

    Chicken Fajita                         >
    26g protein · 5g net carbs · 310 cal
    8.4g protein per 100 cal
    [Existing dietary indicators]

Do not add an "Unverified" badge to every food item.

The absence of a report means availability is unknown, not confirmed.

### 6.4 Food Row With Availability Report

When a relevant report exists, add one compact status line beneath the existing food information.

    Chicken Fajita                         >
    26g protein · 5g net carbs · 310 cal
    8.4g protein per 100 cal
    [Existing dietary indicators]

    Reported unavailable · 8 min ago

Use restrained visual styling.

Do not remove the original nutritional information or overwrite the official food name.

### 6.5 Food Row With Substitution

Example:

    Chicken Fajita                         >
    26g protein · 5g net carbs · 310 cal
    8.4g protein per 100 cal

    Reportedly replaced with Chicken Tenders
    5 confirmations · 8 min ago

The original food remains identifiable.

The replacement must be clearly distinguished from the published food.

Do not imply that the original food's nutrition applies to the replacement.

### 6.6 Unlisted Food

When students report an item that does not exist on the official menu, display it in a separate contextual group.

    COMMUNITY-REPORTED ITEMS

    Chicken Tenders
    Reported at the entree station
    4 confirmations · 12 min ago
    Nutrition and ingredients unverified

Do not assign nutritional values unless the exact food identity and associated information can be established through an appropriate source.

## 7. Food Detail Design

Use the existing food detail interaction as the primary location for reporting and voting.

Add an Availability section below the existing food information.

Example:

    AVAILABILITY

    Reportedly replaced with Chicken Tenders
    Reported 8 minutes ago

        ↑  7  ↓

    Does this match what you're seeing?

    Report a different change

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

    Report a menu change

    Chicken Fajita
    Cooper · Lunch

    ○ Available
    ○ Ran out
    ○ Not being served
    ○ Replaced with something else

    [Submit report]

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

- Food name.
- Station or category, if known.

Automatically associate the report with the selected dining hall and active meal.

### 8.3 Duplicate Prevention

Before creating a report, check for equivalent active reports.

If an equivalent report already exists, offer the user the opportunity to confirm it instead of creating another report.

Example:

    Someone already reported this change.

    Chicken Fajita replaced with Chicken Tenders

    4 confirmations

    [Confirm report]

This consolidates community observations and reduces duplicate information.

### 8.4 Reporting Restrictions

Allow live reports only for the currently active meal period.

Past and upcoming menus remain browsable, but should not accept live availability reports.

Use the existing service-day and dining schedule logic when determining the applicable meal period.

## 9. Community Voting Design

### 9.1 Voting Semantics

Use familiar upvote and downvote controls inspired by Yik Yak.

However, votes represent factual agreement rather than popularity.

- Upvote: This matches what I am currently observing.
- Downvote: This does not match what I am currently observing.

Explain this distinction through contextual labels or a short first-use explanation.

### 9.2 Voting Interface

    ↑
    7
    ↓

Display the net vote count in the compact interface.

The expanded report view may additionally display:

- Number of confirmations.
- Number of disputes.
- Original report timestamp.
- Most recent independent confirmation.

The selected vote should use the existing teal accent or another accessible selected state.

Do not rely on color alone to communicate selection.

### 9.3 Voting Behavior

- One active vote per anonymous identity per report.
- Selecting the same vote again withdraws it.
- Selecting the opposite vote changes it.
- Update the interface optimistically.
- Roll back the displayed vote if the server rejects the operation.
- Prevent voting on expired reports.
- Prevent clients from directly modifying vote totals.

### 9.4 Conflicting Observations

A downvote does not necessarily mean the original report was false.

Food availability may have changed since the original observation.

Example:

- 5:00 PM: Wings reportedly unavailable.
- 5:15 PM: Wings reportedly replaced with tenders.
- 5:40 PM: Wings reportedly restocked.

Preserve these observations independently.

Allow newer observations to supersede older ones when supported by sufficient evidence.

Do not simply select whichever report has accumulated the most votes.

## 10. Community Updates Sheet

The community updates entry point opens a bottom sheet scoped to the selected dining hall and meal.

Example:

    Menu updates

    Cooper · Lunch

    RECENT CHANGES

    Chicken Fajita
    Replaced with Chicken Tenders
    8 min ago                         ↑ 7 ↓

    Balsamic Grilled Chicken
    Reported unavailable
    12 min ago                        ↑ 4 ↓

    Tomato Soup
    Recently reported available
    3 min ago                         ↑ 2 ↓

    + Report an unlisted food

Sort primarily by recent relevant activity rather than total popularity.

Disputed reports should remain accessible but must be clearly identified.

The sheet should provide a concise overview without introducing comments, profiles or unrelated content.

## 11. Availability States

The application should distinguish the following states:

| State | Meaning |
|---|---|
| Unknown | No relevant community observation |
| Reported available | A recent observation indicates availability |
| Reported unavailable | A recent observation indicates unavailability |
| Reported substituted | A replacement has been reported |
| Community confirmed | Multiple independent identities agree |
| Disputed | Significant conflicting observations exist |
| Stale | Observation is no longer sufficiently recent |
| Expired | Relevant meal period has ended |

### Initial Credibility Rules

Use configurable, explainable rules rather than machine learning.

Suggested starting configuration:

- Three independent confirmations and at least 75% agreement for community-confirmed status.
- Three independent disputes and at least 75% disagreement for community-disputed status.
- A 30-minute recent observation window.
- A 60-minute stale observation threshold.
- Mandatory expiration at the end of the applicable meal period.

These are initial design defaults, not validated accuracy thresholds.

Adjust them based on real usage.

Anonymous identities do not guarantee independent human participants. Community confirmation must not be presented as official verification.

## 12. Protein Picks Integration

Preserve the existing Protein Picks screen, ranking indicators, nutritional summaries and dietary filters.

Community availability should influence recommendation eligibility separately from nutritional scoring.

### Example

Original ranking:

    1. Balsamic Grilled Chicken
    2. Chicken Fajita
    3. Deli Turkey

If Balsamic Grilled Chicken is reported unavailable with sufficient recent community agreement:

    1. Chicken Fajita
    2. Deli Turkey
    3. Diced Chicken Breast

    REPORTED UNAVAILABLE

    Balsamic Grilled Chicken
    Reported unavailable · 5 confirmations

Rules:

- Unknown availability must not automatically exclude a food.
- A single unconfirmed report should produce a warning rather than automatically remove a recommendation.
- Sufficiently confirmed recent unavailability may exclude an item from active rankings.
- Disputed observations should produce a warning.
- Stale and expired reports must not affect ranking.
- Unverified replacement foods must not enter nutrition-based rankings.
- Preserve the existing nutritional ranking algorithm.

Do not combine community popularity with protein ranking.

## 13. Chef Integration

Retain the existing Gemini-powered Chef feature.

Before generating or displaying recommendations:

1. Retrieve the relevant official menu.
2. Retrieve active community observations.
3. Determine eligible food items.
4. Exclude sufficiently confirmed unavailable items.
5. Preserve existing nutrition, dietary and allergen rules.
6. Generate or retrieve the existing Chef recommendations.
7. Validate recommended food IDs and nutritional totals.

If a previously generated recommendation contains a food that becomes unavailable, display a warning.

Example:

    Availability update

    Chicken Fajita has been reported unavailable.

    [View alternatives]

Do not regenerate AI recommendations after every individual vote.

Only reconsider cached recommendations when a meaningful availability state changes.

Use deterministic filtering and existing ranking logic wherever possible to conserve Gemini usage.

## 14. Data Architecture

The official menu pipeline and community pipeline must remain independent.

```mermaid
flowchart TD
    NN[NetNutrition] --> SCRAPER[Scheduled Node.js Scraper]
    SCRAPER --> OFFICIAL[(Official Menu Tables)]

    STUDENT[Student] --> PWA[Existing Vercel PWA]
    PWA --> AUTH[Anonymous Authentication]
    AUTH --> RPC[Secure Database Functions]
    RPC --> COMMUNITY[(Reports and Votes)]

    OFFICIAL --> SNAPSHOT[Cached Menu Snapshots]
    COMMUNITY --> AVAILABILITY[Availability Resolution]

    SNAPSHOT --> MERGE[Menu Presentation]
    AVAILABILITY --> MERGE

    MERGE --> MENU[Menu]
    MERGE --> PICKS[Protein Picks]
    MERGE --> CHEF[Chef]

    COMMUNITY --> HISTORY[Historical Observations]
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
- Reported food name, if applicable.
- Anonymous author reference.
- Observation timestamp.
- Creation timestamp.
- Expiration timestamp.
- Moderation state.

### Report Votes

Store:

- Report reference.
- Anonymous voter reference.
- Vote direction.
- Creation timestamp.
- Most recent update timestamp.

Enforce a unique constraint on report and voter identity.

### Availability Events

Store meaningful historical availability transitions.

Examples:

- Food reported unavailable.
- Unavailability became community confirmed.
- Replacement reported.
- Conflicting observations received.
- Food reportedly restocked.
- Report expired.

These events support historical analysis without requiring indefinite retention of every individual vote.

### Resolved Availability

Expose a derived availability representation containing:

- Menu item reference.
- Current resolved state.
- Supporting report references.
- Confirmation count.
- Dispute count.
- Last relevant observation.
- Expiration time.

Initially implement this using database queries or views.

Introduce materialized or cached representations only if measured performance requires them.

## 16. Authentication and Abuse Prevention

Use Supabase Anonymous Auth when a student first attempts to contribute.

Browsing must remain unauthenticated.

Anonymous authentication should not introduce a visible registration process.

Required protections:

- Row Level Security.
- Server-side input validation.
- Transactional vote operations.
- Per-identity reporting limits.
- Per-identity voting limits.
- CAPTCHA or equivalent abuse prevention where appropriate.
- Duplicate report detection.
- Restricted free-text length.
- Safe rendering of user-generated text.
- Administrative moderation controls.

Anonymous identities reduce participation friction but cannot fully prevent duplicate identities or coordinated manipulation.

University email verification may be considered later if anonymous abuse becomes significant.

Do not introduce it as an initial requirement.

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
- Lightweight periodic polling during active meal browsing.

Use Supabase Realtime only if polling proves insufficient or less efficient.

Suspend polling when the application is in the background.

The initial polling interval should be configurable and adjusted based on observed usage and free-tier capacity.

## 18. Offline and Failure Behavior

The existing PWA should remain useful when community services are unavailable.

If official menu data is cached but community data cannot be retrieved:

- Display the cached official menu.
- Indicate that live availability updates are unavailable.
- Do not present stale community information as current.
- Do not silently accept failed reports or votes.
- Preserve existing offline browsing functionality.

Community functionality must not become a dependency for basic menu browsing.

## 19. Historical Data and Analytics

Retain official menus and useful historical community observations beyond the current five-day window.

Initial target:

- Up to 180 days of detailed historical data.
- Longer retention where actual database capacity permits.
- Upcoming menus limited by source availability.
- Long-term aggregate statistics where useful.

Potential analytics:

- Frequently reported substitutions.
- Foods commonly reported unavailable.
- Time-of-day availability patterns.
- Report confirmation and dispute rates.
- Restocking frequency.
- Dining hall-specific discrepancy patterns.
- Recurring menu cycles.
- Chef recommendations affected by availability changes.

Do not treat report counts alone as actual menu accuracy measurements.

Differences in student participation can produce misleading comparisons.

Preserve observation coverage and sample counts alongside calculated statistics.

No RAG, vector search or additional AI infrastructure is required for these analytics.

## 20. Privacy and Food Safety

Community observations must remain clearly distinguishable from official information.

Use terminology such as:

- Student reported.
- Community confirmed.
- Recently observed.
- Published menu.
- Nutrition unverified.

Avoid terminology such as:

- Guaranteed available.
- Officially confirmed.
- Allergen safe.
- Verified ingredients.

Never allow community voting to establish allergen safety.

Preserve the existing conservative handling of unknown ingredients, allergens and dietary restrictions.

Historical analytics should not expose individual contributor identities.

## 21. Accessibility

Maintain the existing application's accessibility standards.

New controls must support:

- Screen readers.
- Keyboard navigation.
- Accessible vote button labels.
- Adequate touch targets.
- Visible focus states.
- Text-based status descriptions.
- Sufficient contrast.
- Reduced-motion preferences.
- Existing light and dark themes, where supported.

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
| Authentication | Supabase Anonymous Auth |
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

## 23. Initial Release Scope

The first release should contain:

- Contextual community availability indicators.
- Food detail reporting controls.
- Unavailable food reports.
- Substitution reports.
- Unlisted food reports.
- Anonymous upvotes and downvotes.
- Duplicate report consolidation.
- Report expiration.
- Community updates bottom sheet.
- Basic abuse prevention.
- Availability-aware Protein Picks.
- Historical observation retention.

Subsequent releases may introduce:

- Availability-aware Chef improvements.
- More detailed reliability analytics.
- Optional Supabase Realtime.
- Staff reporting capabilities.
- Statistical availability forecasting.

Do not implement these subsequent features until the initial reporting system demonstrates meaningful participation.

## 24. Success Criteria

The design should be considered successful when:

- Students can report a simple menu discrepancy within a few seconds.
- Students can confirm or dispute existing reports without creating duplicate posts.
- Relevant reports appear directly alongside affected food items.
- Existing menus remain readable and visually uncluttered.
- Old reports do not affect new meal periods.
- Official nutrition and allergen information remains protected.
- Community observations improve recommendation relevance.
- Menu browsing remains functional during community service failures.
- Historical observations accumulate into a useful dataset.
- The application remains within verified free infrastructure allowances.

## 25. Open Design Decisions

The following decisions should remain configurable or be validated during development:

- Exact placement of the community updates entry point.
- Exact visual treatment of availability indicators.
- Confirmation and dispute thresholds.
- Report freshness duration.
- Anonymous authentication abuse controls.
- Polling frequency.
- Historical retention duration.
- Conditions for excluding reported unavailable foods from recommendations.
- Whether sufficient community activity eventually justifies a dedicated Live tab.

These decisions should be informed by actual usage rather than unnecessary upfront complexity.

## 26. Final Design Principle

Oswego Dining should remain a dining application, not become a social media application.

Community participation exists to improve the accuracy of the menu and help students decide where and what to eat.

Preserve the existing visual identity, navigation, nutritional functionality and performance.

Introduce the smallest community layer capable of solving the real-world menu accuracy problem.
