# Oswego Dining v2 - Favorite Foods and Push Notifications Design

> **Order and status:** see [2026-12-16-v2-roadmap.md](2026-12-16-v2-roadmap.md). It says which step comes next and what is done; this document owns the design detail only.

## 1. Overview

Introduce personalized food alerts that notify students when their favorite foods appear on upcoming dining hall menus.

Students should no longer need to manually check every dining hall and meal period to determine whether a particular food is being served.

This feature should provide immediate value regardless of the number of active users and create a natural incentive for:

- Google account registration.
- PWA installation.
- Repeat application usage.
- Community participation.
- Long-term user retention.

Unlike community reporting, favorite food alerts do not depend on an established user base.

### 1.1 Dependencies

This design depends on two sibling specs and does not stand alone past phase F2 (section 26).

| Dependency | Spec | What this design takes from it |
|---|---|---|
| Backend migration | `2026-12-11-v2-migration-design.md` | Supabase PostgreSQL, the GitHub Actions scrape pipeline, indefinite menu and nutrition history, stored itemOid and name pairs. |
| Authentication | `2026-12-11-authentication-design.md` | Google sign-in through Supabase Auth, the `oswego.edu` campus-affiliation attribute (section 3 of that spec; verified means `email_verified` true and `hd` equal to `oswego.edu`, and any oswego.edu account counts), the sign-in sheet. |
| Community accuracy (optional) | `2026-12-11-community-accuracy-design.md` | Availability states used by the optional "reported availability" field (6) and future alert types (7.3). Nothing here blocks on it. |

Apps Script keeps serving live hall open/closed status (`src/Hours.js`, the 5-minute worker in `src/Triggers.js`). Menus, nutrition, favorites and alerts move to Supabase.

Menu and nutrition history is kept indefinitely, as the migration spec (section 14) states; food identity (4.3) and historical search (5) need the full record. Rows are small, so measure growth in phase F2 and report it in the section 24 quota check.

Phase F1 (section 26) has no dependency on either spec and ships on today's architecture.

## 2. Product Goals

- Help students avoid missing their favorite foods.
- Make upcoming menu data more useful.
- Increase voluntary Google OAuth registrations.
- Encourage PWA installations through meaningful functionality.
- Increase daily and weekly active users.
- Improve user retention.
- Create measurable product adoption metrics.
- Maintain the strict zero-cost infrastructure requirement.

## 3. Non-Goals

- Developing native iOS or Android applications.
- Introducing paid notification providers.
- Requiring authentication for basic menu browsing.
- Sending unsolicited notifications.
- Introducing advertising or promotional notifications.
- Building additional AI or RAG infrastructure.
- Redesigning the existing application navigation.
- Collecting unnecessary personal information.
- Personal daily targets or goals. Favorites are a saved list, not a nutrition target. The product rule that "Everyone gets the same ranking" is unchanged.

## 4. Favorite Foods

### 4.1 Saving Favorites

Allow students to save individual foods directly from the existing food detail sheet.

Use a Lucide `bookmark` icon as the favorite control (filled when saved). Do not use a heart: the heart icon already means the Heart Healthy preference in the allergen and preference filter, and a second meaning would confuse both. Do not use emoji or text glyphs. The control is an icon button with an accessible name ("Save {Name}" / "Remove {Name} from saved", as in the UI component spec), a tap target of at least 44px and 4.5:1 contrast, and `aria-pressed` for state. Add the icon to `THIRD_PARTY_NOTICES.md` if it is not already listed.

Example:

    Buffalo Chicken Wings                 [bookmark]

    32g protein · 4g net carbs · 420 cal

    [Existing nutritional information]

    Notify me when this food returns

Phase F1: selecting the control saves the food on the phone and needs no account (4.2).

Phase F3 onward: selecting the control saves the food to the student's account. If the student is not authenticated, the save still succeeds on the phone, and the sign-in sheet from the authentication spec (section 4 of that spec) offers to keep favorites across devices. After sign-in, local favorites are merged into the account (4.2). Saving never waits on sign-in.

Beef and unverified-ingredient items follow the existing product rules: they stay out of Picks and Chef but remain visible in Menu. They can be saved and still alert (7.4).

### 4.2 Persistent Favorites

Phase F1 stores favorites on the phone (`localStorage`, key `od.favorites.v1`, at most 200 favorites). Each favorite is `{itemOid, normalizedName, name, savedAt}`, where `normalizedName` follows the rule in 4.3. A saved food counts as served in a menu when its `itemOid` or its `normalizedName` matches. They survive closing the app and normal updates. They do not survive clearing site data, reinstalling the PWA, or moving to another device. State this in the interface ("Saved on this phone").

From phase F3, favorites are associated with the authenticated user rather than an individual browser session.

Students should retain their favorites when:

- Switching devices.
- Signing out and signing back in.
- Reinstalling the PWA.
- Clearing browser storage.
- Accessing the application from another supported browser.

On first sign-in, merge local favorites into the account by union (no deletions), then keep the account as the source of truth. A student who signs out keeps a local copy of what was saved on that phone until they choose "Remove from this phone".

Limit: 200 favorites per account.

### 4.3 Food Identity

Favorites should reference stable internal food identities rather than individual daily menu entries.

A student saving Buffalo Chicken Wings should receive relevant alerts whenever that food appears again.

Today the only key is NetNutrition's `itemOid` (`src/Parse.js`, item rows). Menu rows are keyed `menuDate|unitOid|menuOid|courseOid|itemOid` (`src/Scrape.js`), so each occurrence carries an `itemOid` and a name and nothing else. Whether an `itemOid` stays the same across terms, recipe edits and halls is unproven. The design must not assume it.

#### Phase F0 spike

Before building matching, log every `(itemOid, itemName, normalized name, unitOid, menuDate)` observation for at least 21 days. Until the v2 pipeline exists, a temporary Apps Script log (the `IdentityLog` tab, roadmap step S1) is the spike input. From roadmap step S6, the v2 migration pipeline logs these into `food_identity_log` as a side effect of scraping (migration document, section 7.3) and continues the log; the spike needs no feature code. This section is the single owner of identity, normalization and the spike; the migration document points here and defines no rule of its own. Then answer:

1. For each normalized name seen on at least 3 distinct dates, does it map to one `itemOid`? Report the share that does.
2. Does any single `itemOid` map to more than one normalized name? List them.
3. Does the same food keep one `itemOid` across halls and meals?
4. Is any `itemOid` reused for a materially different food?

The spike cannot cover a term change, so term-to-term stability stays unproven after phase F0. The v1 rule is built to be safe without it. Repeat the four questions after the next term change and record the result; the logging continues (in `food_identity_log` once the pipeline exists) so the question can be rechecked after each later term too. The temporary Sheets log is removed in roadmap step S20.

Decision gate: if question 4 finds any reused `itemOid` for a different food, drop the `itemOid` branch of the rule below and match on normalized name alone.

#### v1 matching rule

Two menu occurrences are the same food when either:

- they have the same `itemOid`; or
- they have the same normalized name.

Prefer a missed match over a wrong match. A student who misses one alert loses little; a wrong alert ("Your favorite is back" for a different dish) loses trust. So there is no fuzzy matching, no similarity score and no AI-based matching in v1. `pg_trgm` is used for search (5), never for identity.

Resolution: a `food_identities` row represents one food. A `food_aliases` table maps each seen `itemOid` and each normalized name to an identity. The first sighting of an unseen `itemOid` and unseen normalized name creates a new identity; a sighting that matches an alias attaches to that identity; a sighting whose `itemOid` matches identity A and whose normalized name matches identity B is a conflict. On conflict, do not merge: attach to the `itemOid` identity, record the conflict for review, and do not generate alerts from the name-only link until reviewed.

A manual alias table (owner-edited, phase F2 onward) can later merge identities (for example a renamed dish) or split them. Merges are never automatic.

#### Name normalization

Apply these steps in order, and no others:

1. Unicode NFKC.
2. Lowercase.
3. Remove diacritics (NFD, then drop combining marks).
4. Replace `&` with `and`.
5. Replace every character that is not a letter or digit with a space.
6. Collapse runs of whitespace to one space and trim.

No stemming, no plural folding, no word removal. Text in parentheses is kept as words, because "Chicken Tenders (Plain)" and "Chicken Tenders (Buffalo)" are different foods. Example: `Buffalo Chicken Wings (6 pc)` becomes `buffalo chicken wings 6 pc`.

Normalization is versioned (`norm_version`). Changing it requires re-deriving aliases in one migration and is a reviewed change.

#### Versions and changes

A recipe or nutrition change under the same identity is a new version of that food, not a new food. Each occurrence stores a version hash of its nutrition values, ingredient text and allergen list.

Different dining hall locations are the same food. Alerts name the hall.

## 5. Universal Food Search

Introduce search across all dining halls, meal periods and available dates.

Students should be able to search for a food without manually selecting each dining hall.

Search covers two kinds of result:

- Upcoming: occurrences in the scrape window. Today the window is today and tomorrow (`CONFIG.syncDays = 2` in `src/Config.js`). Lookahead beyond tomorrow is a dependency on the migration pipeline: the pipeline must scrape that far, and NetNutrition must publish that far. Until then, upcoming results never show a date after tomorrow. If the migration raises the window, search and the Favorites screen show whatever is stored, with no change to this design.
- Past: occurrences from stored history (indefinite), shown as "Last served" with the most recent date and hall. This answers "when did we last have wings", which upcoming data cannot.

Example:

    Search: Chicken Wings

    UPCOMING MENUS

    Buffalo Chicken Wings
    Today · Cooper · Dinner

    BBQ Chicken Wings
    Tomorrow · Lakeside · Lunch

    LAST SERVED

    Buffalo Chicken Wings
    Dec 7 · Pathfinder · Dinner

    [Notify me when this food returns]

Use PostgreSQL-based search with:

- Case-insensitive matching.
- Partial name matching.
- Full-text search where useful.
- Fuzzy matching through pg_trgm where necessary.
- Dining hall filters.
- Date filters.
- Meal period filters.

Do not introduce vector search or embedding infrastructure.

Search must remain available without authentication. Phase F1 has no historical search: it can only filter the days the app loads, which are today and tomorrow (the page fetches tomorrow's `day` file when search opens).

Search results follow the same rules as Menu: beef and unverified items appear, with their existing badges. The allergen filter on the phone applies to search results the same way it applies to Menu.

## 6. Favorites Interface

Preserve the existing Menu, Picks and Chef navigation.

Designer's call (2026-12-16), owner may override: the F1 interface is the bookmark control on rows and the food sheet, the favorites strip on Menu (UI design 6.3) and the signed-out "Saved on this phone" list in the account sheet (UI design 6.7). There is no separate Favorites screen and no "On today's menu" badge in v2; the strip replaces both. The rest of this section describes the later phases.

Initially provide access to favorites through the account interface and contextual food controls. "Account interface" means the settings sheet that the About sheet opens from the menu bar; before phase F3, which has no account, it is the same sheet showing "Saved on this phone".

A dedicated Favorites screen, opened from that sheet as a pushed screen, may be introduced without adding another primary navigation tab.

Example:

    YOUR FAVORITES

    Buffalo Chicken Wings
    Tomorrow · Cooper · Dinner
    Notifications on

    Balsamic Grilled Chicken
    Today · Cooper · Lunch
    Notifications on

    Chicken Parmesan
    Not on upcoming menus
    Last served Dec 7 · Pathfinder · Dinner
    Notifications on

Each saved food should display:

- Food name.
- Next known appearance.
- Dining hall.
- Meal period.
- Notification preference.
- Reported availability (optional, shown only once the community spec ships and only when a recent report exists; otherwise omitted, never "unknown").

Phase F1 shows the favorites strip on Menu (saved foods served in the selected day, with hall and meal where the strip shows them) and the "Saved on this phone" list in the account sheet. It replaces the earlier "On today's menu" badge and Favorites screen (see the designer's call above). This is the no-account, no-push version of the feature and has value on its own.

Allow users to remove favorites and independently enable or disable notifications for each.

Saving a favorite must not require granting notification permission.

## 7. Notification Experience

### 7.1 Initial Notification Type

The first release should support favorite food alerts.

Alerts are grouped. A student gets at most one notification per day (7.5), listing all of that day's matches for today's service date, not one notification per hall or per food.

Example, one match:

    Oswego Dining

    Buffalo Chicken Wings are listed for
    dinner at Cooper today.

Example, several matches:

    Oswego Dining

    3 favorites are listed for today:
    Buffalo Chicken Wings, Chicken Parmesan
    and 1 more.

Notifications use text only: no emoji, no exclamation-point marketing tone. The title is "Oswego Dining" or "Favorites on today's menu".

Notifications open the relevant dining hall, date and meal directly. A grouped notification opens that service date's Favorites "Today" group.

Avoid sending users to a generic application homepage. Deep links need a client router (17.2); the page does not read any query or hash today.

### 7.2 Notification Accuracy

Distinguish published menu information from observed availability.

Correct:

    Chicken wings are listed for dinner at Cooper.

Incorrect:

    Chicken wings are definitely available at Cooper.

Community reports may support additional availability notifications later.

Published menu information alone must not be represented as confirmed real-world availability.

### 7.3 Future Notification Types

Design the system to support additional notification categories without requiring an architectural rewrite.

| Notification type | Description |
|---|---|
| Favorite food | Saved food appears on an upcoming menu |
| Meal reminder | Upcoming meal contains a saved food |
| Availability confirmation | Favorite food was recently reported available |
| Substitution | Favorite food was reportedly replaced |
| Unavailability | Favorite food reportedly ran out |
| Restocking | Previously unavailable food reportedly returned |
| Special dining event | A special menu becomes available |
| Daily digest | Summary of selected upcoming menus |

Only favorite food alerts are required for the initial release.

Other categories should remain optional and be introduced based on actual demand. The grouped alert in 7.1 is a per-favorite digest by service date, not the general "Daily digest" of menus above.

### 7.4 Content Rules

- Beef and unverified-ingredient items still alert when they are favorites, because Menu shows them. Alert text for those items adds the same label the Menu row shows ("Beef" or "Unverified"). They never appear in Picks or Chef because of an alert.
- Alert text never says "safe", "allergen-free" or "free of" anything. It never lists allergens as a reassurance. Allergen wording stays as the dining hall names it, in the app.
- Alerts are favorites-only. Alert text never names, lists or compares allergens, and no "ingredients changed" or allergen-change note is ever added.
- Allergen and preference filters stay exactly as today: saved on the phone, applied in Menu and Picks only, and unknown to the server. They do not affect alerts, and nothing about them is synced to the account. No alert text implies a filter was applied.
- Pork and Beef hide switches (Meats) are likewise phone-side only and not applied to alerts.
- "Meaningfully changed" (used in 14) has one definition: an occurrence is new, is restored after being removed, or has moved to a different hall or meal. Nutrition-only edits to an existing occurrence are not meaningful and do not re-alert.

### 7.5 Alert Timing

The scrape window today is today and tomorrow (`CONFIG.syncDays = 2`), the daily sync runs at 04:00 America/New_York (`src/Triggers.js`) with incremental scrapes about every 2 hours after it (migration document, section 9), and the service day rolls over at 3:00 a.m. America/New_York. Alert timing is built on that. Owner decision (2026-12-15): alerts send once per day, covering today's service date only:

| Send | Nominal time (ET) | What it sends |
|---|---|---|
| Morning | 08:00 | Matches for today's service date, from the latest stored data, after the 04:00 scrape. One send per day. |

- Matching runs after every scrape (04:00 and about every 2 hours) and covers today's service date only; no outbox row is created for tomorrow. Each match step creates outbox rows with `send_after` set to 08:00 ET today. Foods that appear after the 08:00 send are not alerted that day. The 08:00 dispatch run does not scrape; it sends what the latest stored data produced.

- Expiry: a row expires when the last meal included in it ends, taken from `mealEndsFor_` in `src/Hours.js` for that hall and weekday. A row for dinner expires at dinner close, not at the send. Expired rows are never sent. If hours data is unavailable, fall back to the regular hours in `CONFIG.hoursFallback`, and if that fails too, expire at 23:59 ET on the service date.
- Push TTL: set the `TTL` header to the lesser of the seconds until expiry and 43,200 (12 h), never more than expiry. A device that is offline past that never shows a stale alert.
- Topic: set the `Topic` header to `fav-<service date>` (for example `fav-2026-12-14`, within the 32-character limit) so a repeated send for the same date replaces an undelivered one on the push service.
- Urgency: `normal`.
- GitHub Actions scheduling is best-effort and can run late (section 18). The 08:00 send tolerates a start up to 3 h late (11:00); after that, today's rows are dropped, not carried to tomorrow, and anything for a meal that has ended is dropped either way. State this in the interface: alerts are not scheduled to the minute.
- Frequency: at most 1 notification per user per day (one fixed morning send, covering today's service date). Each notification lists up to 3 foods and "and N more". Students cannot raise the cap in v1.

If a scrape fails, existing stored menus still produce the morning alert from the last good data, and no alert is created for data that was not stored.

## 8. Browser and PWA Support

Use standards-based Web Push rather than native application notifications.

The application already operates as a PWA and has an existing service worker (`web/sw.js`).

Extend the existing service worker to support notification delivery.

Expected platform behavior:

| Platform | Background push support | Installation requirement |
|---|---|---|
| Android Chrome | Supported | No installation required |
| Desktop Chrome | Supported | No installation required |
| Microsoft Edge | Supported | No installation required |
| Firefox | Supported on compatible platforms | Generally not required |
| macOS Safari | Supported versions | Generally not required |
| iPhone and iPad | iOS/iPadOS 16.4+ Home Screen web apps | Home Screen installation required |

Browser and operating system support must be verified before release.

Notification delivery depends on:

- Browser compatibility.
- Operating system settings.
- User-granted permission.
- Active push subscription.
- Network availability.
- Browser background behavior.

Use runtime capability detection rather than relying exclusively on browser identification.

### 8.1 Push payload and Declarative Web Push

Safari 18.4 and later on iOS, iPadOS and macOS supports Declarative Web Push: the push service delivers a JSON message in the declarative format and the browser shows the notification without running the service worker. Support both paths with one payload:

- The payload is JSON in the declarative format (`web_push: 8030`, `notification` object with `title`, `body`, `navigate` and `silent: false`) and under 4 KB (target 1 KB; the push protocol limit is about 4,078 bytes).
- Safari 18.4 and later handles it declaratively. All other browsers, and older Safari, run the service worker `push` handler, which reads the same JSON and shows the notification.
- The `navigate` URL is the deep link (17.2). It is always on the app's own origin.

Every service worker push handler must call `showNotification` on every push (the Push API `userVisibleOnly: true` contract). A push that does not show a notification can lead Safari and others to revoke the subscription. A payload that cannot be parsed shows a generic "Oswego Dining: open the app to see today's favorites" notification instead of nothing.

## 9. Notification Permission Flow

Do not request notification permission immediately when users open the application.

Request permission only after a meaningful user action, and only inside the tap handler of a button that asks for it. The permission prompt must never be a side effect of saving or signing in, and must never run from page load or a redirect return. Sign-in leaves the app (OAuth redirect) and returns to a fresh page load, so the permission request cannot be chained after it.

Recommended flow:

1. Student discovers a favorite food.
2. Student saves the food. (Saved on the phone at once.)
3. Student is offered "Keep favorites across devices and get alerts" and signs in with Google if they choose to. This is its own step.
4. After returning from sign-in, the student sees the Favorites screen with a "Turn on food alerts" button. This is a separate tap, and nothing was requested yet.
5. Application checks notification compatibility (8, 10).
6. Application explains the benefit and the limits ("Alerts are sent about 8:00 a.m., at most once a day. Stop any time in settings.").
7. Student taps "Allow notifications", which is the only call to `Notification.requestPermission()`, and then grants browser notification permission.
8. Application registers the push subscription (9.1).
9. Subscription is associated with the authenticated account.

If permission is denied:

- Preserve the saved favorite.
- Continue supporting normal menu browsing.
- Display upcoming appearances within the application.
- Do not repeatedly prompt the user. Show the "Turn on food alerts" button at most once per 30 days after a denial, and never after the browser records a block.
- Provide instructions for changing notification permissions if requested.

### 9.1 Subscription registration

- On every app open, when the student is signed in and permission is already granted, call `pushManager.getSubscription()`. If there is none, subscribe; in either case upsert the subscription through the `upsert_push_subscription` RPC (endpoint, keys, user-agent class, `last_seen_at = now()`). Do not rely on `pushsubscriptionchange`: it is not reliable on all browsers, including Safari.
- The upsert is idempotent on endpoint, so repeated opens create no duplicates.
- Subscriptions not seen for 60 days are marked inactive, and inactive subscriptions are deleted 30 days after deactivation (90 days after last seen, in total).
- A student who signs out on a device removes that device's subscription at sign-out (`unsubscribe` plus RPC delete), so a shared phone does not keep alerting the previous user.

## 10. iPhone Installation Experience

On supported iPhones and iPads, Web Push requires the application to be installed as a Home Screen web app.

When a user attempts to enable notifications from a regular browser tab, display a contextual installation guide.

An installed Home Screen app has storage separate from Safari: it does not share the Safari tab's cookies, `localStorage` or Supabase session. A student who saved favorites and signed in inside Safari starts the installed app signed out and with no local favorites. So:

- The guide tells the student to sign in again inside the installed app, and that signing in restores their favorites (phase F3 and later).
- Phase F1 favorites are local, so they do not carry over from Safari to the installed app. The guide says so ("Saved foods in Safari stay in Safari"), and offers sign-in as the way to keep them.
- The sign-in must work from inside the installed standalone app. The authentication spec owns the flow; this design requires it to be tested on a real device in standalone mode before phase F4 (acceptance, 27).
- The permission request (9) happens in the installed app, never the Safari tab.

Example:

    Never miss your favorite food

    Add Oswego Dining to your Home Screen
    to receive food alerts.

    1. Open the browser's Share menu.
    2. Select Add to Home Screen.
    3. Open Oswego Dining from your Home Screen.
    4. Sign in again. Your favorites come with you.
    5. Turn on food alerts.

    No App Store download required.

Adapt the instructions to the user's supported browser and operating system.

Do not display installation prompts to users whose existing browser environment already supports notifications.

PWA installation should be encouraged through useful functionality rather than intrusive banners.

### 10.1 Manifest tasks

The manifest (`web/manifest.webmanifest`, linked at `web/index.html` line 10) is installable (name, short name, start URL, scope, standalone display, icons) but needs two changes before phase F4:

- Add `"id": "/"` so the installed app's identity does not change if `start_url` ever changes, and subscriptions stay attached to one app.
- Replace the stale description "What to eat at SUNY Oswego dining halls, ranked for your goals." "Ranked for your goals" implies personal targets, which the product rules forbid. Use text consistent with the page meta description: "What to eat at SUNY Oswego dining halls: menus, nutrition and allergens, with the most protein per calorie first."

`tests/pwa.test.js` (manifest identity test) must be updated in the same change: assert `id`, and assert the description does not contain "goals".

## 11. Technical Architecture

```mermaid
flowchart TD
    NN[NetNutrition] --> SCRAPER[Scheduled Node.js Scraper]
    GHA[GitHub Actions] --> SCRAPER

    SCRAPER --> DB[(Supabase PostgreSQL)]

    STUDENT[Student] --> PWA[Vercel PWA]
    PWA --> AUTH[Google OAuth via Supabase Auth]

    AUTH --> FAVORITES[Saved Favorites]
    PWA --> SUBSCRIPTIONS[Browser Push Subscriptions]

    FAVORITES --> DB
    SUBSCRIPTIONS --> DB

    SCRAPER --> MATCHER[Favorite Food Matching Engine]
    DB --> MATCHER
    MATCHER --> OUTBOX[Notification Outbox]
    OUTBOX --> DISPATCHER[Dispatch step in the same GitHub Actions workflow]

    DISPATCHER --> PUSH[Browser Push Services]
    PUSH --> SW[PWA Service Worker]
    SW --> NOTIFICATION[Device Notification]
    NOTIFICATION --> PWA
```

The system should reuse the existing proposed infrastructure.

No continuously running notification server is required. Live hall status and hours stay on Apps Script and are not part of this flow.

## 12. Technology Stack

| Component | Technology |
|---|---|
| Frontend | Existing HTML, CSS and JavaScript PWA |
| Hosting | Vercel Hobby |
| Authentication | Google OAuth through Supabase Auth |
| Database | Supabase PostgreSQL Free |
| ORM | Drizzle |
| Scraper | Node.js, TypeScript, Cheerio and Undici |
| Scheduler | GitHub Actions |
| Food search | PostgreSQL |
| Fuzzy search | pg_trgm |
| Notification transport | Web Push API |
| Push sender authentication | VAPID |
| Notification dispatch | Node.js web-push package, run inside the scrape workflow |
| Background notification handling | Existing service worker |
| Product analytics | PostgreSQL and existing Vercel Analytics |

Target recurring infrastructure cost: $0.

Do not introduce Firebase, OneSignal, Twilio or another external notification provider unless a demonstrated requirement cannot be met by the existing architecture.

## 13. Conceptual Data Model

### Food Identities and Aliases

Tables: `food_identities`, `food_aliases`

Suggested fields:

- Identity ID, first seen date.
- Alias type (`item_oid` or `name_norm`), alias value, identity ID, `norm_version`.
- Conflict flag and reviewed-by-owner timestamp.

Unique on (alias type, alias value). See 4.3.

### Menu Occurrence Versions

Each stored occurrence carries the identity ID and a version hash of nutrition values, ingredient text and allergen list. Retained indefinitely (section 1.1).

### User Favorites

Table: `user_favorites`

Suggested fields:

- Favorite ID.
- User ID.
- Food identity ID.
- Created timestamp.
- Notifications enabled.
- Optional dining hall preference.
- Optional meal period preference.

Enforce uniqueness for the relevant user and food combination. Cap of 200 rows per user, enforced in the writing RPC.

### Push Subscriptions

Table: `push_subscriptions`

Suggested fields:

- Subscription ID.
- User ID.
- Push endpoint.
- Public encryption key.
- Authentication secret.
- Created timestamp.
- Last seen timestamp (set by the upsert on every app open).
- Last successful delivery timestamp.
- Last failure timestamp.
- Active status.

Support multiple subscriptions per user to accommodate multiple devices. Cap at 5 active subscriptions per user; the oldest by last seen is deactivated when a sixth registers.

The push endpoint and keys are personal data: a push endpoint identifies a device and, with the keys, allows sending to it. Access rules:

- No client `SELECT` on this table, for any role. Row Level Security denies all reads from the client.
- Client writes only through RPCs (`upsert_push_subscription`, `delete_push_subscription`), which take the user ID from the verified JWT, never from a parameter.
- The dispatcher reads with the service role in GitHub Actions only.
- `user_id` references the auth user with `ON DELETE CASCADE`, so deleting an account deletes its subscriptions, favorites and preferences.

### Notification Preferences

Table: `notification_preferences`

Suggested fields:

- User ID.
- Favorite food alerts enabled.
- Meal reminders enabled.
- Availability alerts enabled.
- Time zone (fixed to America/New_York in v1; the field exists for later use).
- Updated timestamp.

Only expose notification categories that are actually implemented.

### Notification Outbox

Table: `notification_outbox`

Suggested fields:

- Notification ID.
- User ID.
- Notification type.
- Food identity reference list.
- Menu occurrence references.
- Service date.
- Send-after timestamp.
- Expiration timestamp.
- Deduplication key.
- Delivery status (`pending`, `sending`, `sent`, `expired`, `failed`).
- Lease-until timestamp.
- Attempt count.
- Last attempt timestamp.

The outbox should separate notification creation from delivery.

### Notification Deliveries

Table: `notification_deliveries`

Suggested fields:

- Delivery ID.
- Notification ID.
- Subscription ID.
- Delivery attempt timestamp.
- Delivery result.
- Failure category.
- Provider acceptance timestamp.

Do not interpret successful provider acceptance as proof that a user saw the notification.

## 14. Notification Matching Engine

Run the matching engine after every successful scrape (04:00 and the incremental runs), inside the same workflow run.

The matching engine should:

1. Identify new, restored or moved menu occurrences ("meaningfully changed", defined in 7.4). Nutrition-only edits are not matched.
2. Find matching user favorites by food identity.
3. Evaluate notification preferences.
4. Check whether the notification has already been generated.
5. Create eligible notification outbox records, grouped by user and service date for the 08:00 send (7.5).
6. Dispatch pending notifications (16).
7. Record delivery outcomes.

Only process relevant changes.

Do not scan every user and every historical menu during every scrape.

Use indexed PostgreSQL queries and batch processing.

### Matching Example

A new menu contains:

    Buffalo Chicken Wings
    Cooper
    December 14
    Dinner

The matching engine identifies users who:

- Saved Buffalo Chicken Wings.
- Enabled favorite food notifications.
- Have a valid push subscription.
- Have not already received the corresponding alert.

Generate the appropriate notification for each eligible user.

## 15. Duplicate Notification Prevention

The scraper may retrieve the same menu repeatedly.

Students must not receive the same notification after every successful scrape.

Use deterministic deduplication keys on each (user, favorite occurrence) pair based on:

- User identity.
- Notification type.
- Stable food identity.
- Dining hall.
- Service date.
- Meal period.

Example:

    user_123:favorite:food_456:cooper:2026-12-14:dinner

Enforce uniqueness at the database level. The daily grouping (7.1) happens after deduplication: a favorite already alerted earlier the same day is not included again.

Support legitimate new notifications when:

- A food appears during a different meal.
- A food appears on a different service date.
- A meaningful availability change occurs.
- A previously canceled menu occurrence is restored.

Avoid duplicate delivery during concurrent workflows or retry operations. The concurrency group and `FOR UPDATE SKIP LOCKED` claim (16) cover this.

Recognize that exactly-once external push delivery cannot be guaranteed in every failure scenario. A crash after a push service accepts a message and before the outbox row is marked sent can send it twice. The `Topic` header (7.5) makes the second send replace the first on devices that have not shown it yet.

## 16. Notification Dispatch

Dispatch runs at $0 as a step in the scrape workflow itself, on GitHub Actions. There is no separate server and no Supabase Edge Function or database trigger sender.

Use the Node.js `web-push` package with VAPID credentials.

Store private VAPID credentials securely in GitHub Actions secrets (and Supabase secrets only if a function ever needs them).

Never expose private VAPID keys to the frontend. The public key is delivered to the page as a build-time constant.

Workflow shape:

- One workflow file. Scrape-and-match entries run at 04:00 and about every 2 hours after it (migration document, section 9); the match step runs after every scrape. One dispatch-only entry (08:00 ET) skips the scrape and sends from the latest stored data; a late cron start is tolerated up to the limit in 7.5. All times are America/New_York, expressed in UTC with daylight saving handled by two schedules per entry or a guard step that checks the New York hour.
- A workflow `concurrency` group (for example `menu-pipeline`) with `cancel-in-progress: false`, so a late scrape and a dispatch run never overlap and a queued run is not cancelled.
- Claim outbox rows with an RPC that runs `UPDATE ... WHERE id IN (SELECT id FROM notification_outbox WHERE status = 'pending' AND send_after <= now() AND expires_at > now() ORDER BY send_after LIMIT 200 FOR UPDATE SKIP LOCKED)` and sets `status = 'sending'` with a 10-minute `lease_until`. Rows whose lease has passed return to `pending` while attempts are below 3.
- Bounded concurrency: 10 sends at a time.
- Per-send handling:
  - 201: mark the row sent, update last successful delivery.
  - 404 or 410: the subscription is permanently invalid, so deactivate it (never retry).
  - 429, and 5xx: honor `Retry-After` when present (wait at most 60 s in the run), otherwise back off exponentially from 2 s with jitter; at most 3 attempts per row. After that, leave the row `pending` with its original expiry until expiry (tomorrow's run never sends it), or mark it `failed` if expired.
  - Other 4xx: mark failed, log the category, do not retry.
- Payload under 4 KB (target 1 KB), JSON in the 8.1 format.
- Structured logs of status codes and counts only. No endpoints, keys or notification text in logs.

Do not repeatedly retry permanently failed subscriptions.

Do not send expired food alerts after the relevant meal has ended. The claim query already filters on `expires_at`; the sender re-checks it before the HTTP call.

GitHub Actions cron can run late, sometimes by tens of minutes and occasionally skipped. Design for it: rows persist until expiry, a late run is tolerated up to the limit in section 7.5, and after that today's rows are dropped. If the repository is private, count run minutes against the free allowance in the section 24 check; dispatch-only runs are short (target under 2 minutes).

## 17. Service Worker Integration

Extend the existing service worker rather than introducing a competing service worker.

Support:

- Push event handling that always shows a notification (8.1).
- Notification display.
- Notification click handling.
- Deep links to relevant menus.
- Opening or focusing an existing application window.
- Safe fallback navigation.

Preserve existing:

- Offline menu caching.
- Application update behavior.
- Static asset caching.
- Existing PWA functionality.

### 17.1 Compatibility with the current worker

`web/sw.js` has a `VERSION` constant stamped by `scripts/sync-gas-ui.js` (`stampSw` rewrites only the `const VERSION` line) from a hash of `web/index.html`, an install that precaches the shell and calls `skipWaiting`, an activate that claims clients, and a fetch handler that answers every same-origin navigation with the cached `/`. Adding `push` and `notificationclick` listeners is compatible: they sit beside the existing listeners, `stampSw` does not touch them, and `tests/pwa.test.js` checks the VERSION match, the precache list and that `/api/` is never intercepted, none of which change. Add tests that assert the two listeners exist and that every `push` code path reaches `showNotification`.

A new worker version does not invalidate a push subscription; subscriptions belong to the registration, not the script version. Keep the worker at the same scope and URL. `skipWaiting` plus `clients.claim` means a new worker serves the next push at once.

### 17.2 Deep links need a client router

Every navigation is answered with the cached `/` (the fetch handler matches `/`, so a query string does no harm), and the page reads no query string or hash today (`web/index.html` has no `location.search` or `location.hash` handling). A notification that opens `/?hall=...` would load the app and ignore the link. Add a small router to `web/index.html`:

- Link format: `/?d=<service date>&h=<unitOid>&m=<menuOid>` for one food and `/?d=<service date>&fav=1` for a grouped alert. Unknown or malformed values are ignored and the app opens normally.
- On load, and when the service worker posts `{type:'open', url}` to an already open window, parse the link, switch the shared selected meal to that hall, date and meal, open the Favorites group or the food sheet, then `history.replaceState` to `/` so a reload does not repeat it.
- `notificationclick`: close the notification, find an existing window with `clients.matchAll({type:'window', includeUncontrolled:true})`, `focus()` it and post the link; if none exists, `clients.openWindow(link)`. Reject any link that is not same origin and fall back to `/`.
- The router reuses the one-selected-meal-across-tabs behavior already in the app, and the day data rolls over at 3:00 a.m. ET. If the linked date is no longer in the loaded data, show today's menu with a one-line "That menu has passed" note.
- Tests: link parsing (valid, malformed, cross-origin) and the worker's click handler logic.

Review the existing service worker implementation before making changes.

## 18. Scheduling Strategy

Reuse the existing proposed GitHub Actions scraper workflow, with the entries in section 16.

After a successful scrape:

    Scrape menus
        -> Validate results
        -> Update PostgreSQL
        -> Publish official menu snapshots
        -> Match favorite foods
        -> Create notification records
        -> Dispatch eligible notifications at the 08:00 send

If notification processing fails, official menu publication must remain successful.

Notification failures should not cause valid scraped data to be rolled back.

A separate scheduled notification workflow is not needed in v1: the dispatch-only entry of the same workflow handles the 08:00 send and retries.

GitHub Actions scheduling is best-effort and may experience delays.

Do not promise exact notification delivery times.

## 19. Community Availability Integration

Favorite food alerts should eventually integrate with community reporting. This depends on the community accuracy spec and is optional; nothing in phases F0 to F5 requires it.

Example lifecycle:

1. Chicken wings appear on tomorrow's published menu.
2. Interested students receive a favorite food alert.
3. Students visit the dining hall.
4. Students confirm that chicken wings are being served.
5. Other students see the recent confirmation.
6. Chicken wings run out.
7. Students report the change.
8. Interested users may receive an optional availability update.

Community-driven notifications should require meaningful and sufficiently recent evidence. The thresholds (how many reports, how recent) belong to the community spec, and this design adopts them without change.

Do not send a notification after every individual vote.

Do not allow a single unconfirmed report to trigger mass notifications.

Availability notifications should be introduced only after the community reporting system demonstrates sufficient reliability.

## 20. Notification Preferences

Provide a simple account-level notification settings interface.

Example:

    NOTIFICATIONS

    Favorite food alerts                 On
    Meal reminders                      Off
    Availability updates                Off

    Manage device notifications

Only categories that are implemented appear.

Users must be able to:

- Enable or disable all notifications.
- Disable notifications for individual favorites.
- Manage notification categories.
- Unsubscribe individual devices.
- Delete their account and associated subscriptions.

Expired food alerts are never delivered after the relevant meal has ended (7.5).

Use conservative notification frequency limits to prevent fatigue: at most 1 per user per day (7.5).

## 21. Product Analytics

Instrument the feature from the initial release of phase F5.

The primary purpose is to understand whether personalized food alerts improve adoption and retention.

### Adoption Metrics

- Total registered accounts.
- Oswego-affiliated accounts, using the campus-affiliation attribute from the authentication spec (`email_verified` true and `hd` equal to `oswego.edu`; students, staff and alumni all count). This metric is kept because campus affiliation underpins contributor credibility (section 10 of that spec) and gives a defensible number for university stakeholders. It is derived from verified claims only and not collected for any other use.
- Daily active users.
- Weekly active users.
- Monthly active users.
- New registrations.
- Registration conversion rate.

### Favorites Metrics

- Users with at least one saved favorite.
- Total saved favorites.
- Average favorites per participating user.
- Most frequently saved foods in aggregate (see the display threshold in 22).
- Favorite food feature adoption rate.

### Notification Metrics

- Unique notification subscribers.
- Active device subscriptions.
- Notification permission acceptance rate.
- Notifications attempted.
- Notifications accepted by push services.
- Notification failures.
- Notification clicks (counted when a deep link opens the app with a notification marker, not from the service worker alone).
- Notification-driven application visits.
- Notifications sent per user per day (the cap is 1) and send start delay against 08:00 ET.
- Notification unsubscribe rate.

### Retention Metrics

- Day-one retention.
- Day-seven retention.
- Day-thirty retention.
- Retention among users with saved favorites.
- Retention among notification subscribers.
- Returning authenticated users.

### Community Conversion Metrics

- Notification-driven visits resulting in availability reports.
- Notification-driven visits resulting in votes.
- Unique contributors acquired through favorite food functionality.

Clearly distinguish accounts, devices, visitors and active users.

Do not count multiple device subscriptions as multiple unique users.

Do not treat push service acceptance as a notification impression.

Do not claim that notifications caused retention improvements without sufficient supporting analysis.

## 22. Private Admin Dashboard

Extend the proposed private analytics dashboard to include:

- Registered user growth.
- Daily and monthly active users.
- Oswego-affiliated accounts (21).
- Favorite food adoption.
- Notification subscription growth.
- Notification click-through metrics.
- User retention cohorts.
- Most frequently saved foods.
- Community participation.
- Notification delivery failures.
- Database storage usage.
- Infrastructure quota utilization.

Access: the dashboard is reachable only by an allowlisted owner account. Authorization is checked on the server by a role claim in the Supabase JWT (set through app metadata, never by the client) that matches the owner allowlist, and the dashboard queries use SECURITY DEFINER aggregate views or RPCs that re-check the claim. Do not rely on hiding a URL or a client-side check. Everyone else, including signed-in students, gets no response.

Display aggregate metrics by default.

Minimum counts: any aggregate that groups people (most frequently saved foods, per-hall or per-meal splits, cohorts, campus-affiliation counts) shows nothing for a group with fewer than 5 users. "Most frequently saved foods" lists a food only when at least 5 distinct users saved it. Dashboard queries never return user IDs, emails or per-user favorites lists.

Avoid exposing individual dietary preferences or unnecessary personal information.

The dashboard should support date range selection and consistent metric definitions.

Preserve reliable aggregate statistics that can support future portfolio descriptions, resume claims and presentations to university stakeholders.

## 23. Privacy and Security

Favorite foods may reveal personal dietary preferences.

Treat favorites and notification subscriptions as private account data. Push endpoints and keys are personal data too (13).

Requirements:

- Use Row Level Security.
- Restrict users to accessing their own favorites and preferences.
- Restrict push subscription access to authorized operations: no client `SELECT`, writes only through RPC, cascade delete with the account.
- Never expose subscription endpoints publicly.
- Never expose private VAPID credentials.
- Request only necessary Google OAuth scopes.
- Do not collect precise location information.
- Do not collect unrelated Google account information.
- Do not sell or share personal data for advertising.
- Provide account deletion and notification unsubscribe functionality.
- Update the application privacy notice, the About sheet and the accessibility statement. Describe favorites (phone-only in phase F1, account in phase F3), alerts, and that push services run by the browser vendor (Google, Apple, Mozilla, Microsoft) receive the encrypted message.
- Notification text never includes the student's name or email.
- Define retention periods for identifiable analytics and delivery logs.

Retention:

| Data | Retention |
|---|---|
| Favorites, preferences | Until the student deletes them or the account |
| Active push subscriptions | Until unsubscribed, deactivated (404/410), or 60 days unseen (then inactive) |
| Inactive push subscriptions | Deleted 30 days after deactivation (90 days after last seen for inactivity) |
| Delivery rows (`notification_deliveries`) | 30 days, then aggregated to counts and deleted |
| Outbox rows (sent, expired, failed) | 14 days |
| Per-user identifiable analytics events | 90 days, then aggregated |
| Aggregate statistics | 24 months |
| Menu and nutrition history | Indefinite (not personal data) |
| Deleted accounts | Favorites, notification preferences and push subscriptions removed immediately by cascade. Reports and votes follow the authentication document, section 11 (`user_id` set to null); aggregates already counted stay |

Use aggregate statistics for long-term product analysis wherever possible.

## 24. Zero-Cost Infrastructure

The feature must operate within the existing free infrastructure architecture.

Additional technologies:

| Technology | Cost target |
|---|---|
| Web Push API | $0 |
| VAPID authentication | $0 |
| Node.js web-push package | $0 |
| Browser push services | $0 |
| Existing service worker | $0 |
| Supabase database and authentication | $0 within free allowances |
| GitHub Actions processing | $0 within free allowances |
| Vercel frontend | $0 within free allowances |

Verify current provider quotas and acceptable-use policies before deployment. Specifically check Supabase database size and egress with indefinite menu history, Supabase free-project pausing after inactivity, and GitHub Actions use for the public repository, including the 60-day schedule pause (the two dispatch runs a day plus the scrape runs).

Do not enable paid overages.

Resource priorities:

1. Official menu collection and browsing.
2. Authentication and account functionality.
3. Community reporting and voting.
4. Favorite food notifications.
5. Optional analytics processing.
6. Additional notification categories.

When approaching infrastructure limits, reduce or suspend optional processing rather than introducing unexpected charges. Order of reduction: analytics first, then the 08:00 send.

The system must degrade gracefully when notification delivery is unavailable.

## 25. Initial Release Scope

The initial release is delivered in the phases in section 26. In full it includes:

- Favorites saved on the phone, with a favorites strip on Menu (phase F1).
- Universal food search with history (phase F2).
- Google OAuth authentication and persistent saved favorites (phase F3).
- Upcoming favorite food appearances.
- Contextual notification permission requests.
- Web Push subscription registration.
- iPhone PWA installation guidance.
- Favorite food matching.
- Duplicate notification prevention.
- Background notification delivery.
- Deep links to relevant menus.
- Notification preferences.
- Subscription cleanup.
- Basic adoption and retention analytics (phase F5).

Defer:

- Community-triggered push notifications.
- Daily menu digests.
- Advanced meal reminders.
- Personalized recommendation notifications.
- Complex notification scheduling.
- Predictive food availability alerts.

## 26. Phased Delivery

| Phase | Scope | Depends on | Ships when |
|---|---|---|---|
| F0 | Identity spike: log `(itemOid, name)` pairs for at least 21 days, answer the four questions in 4.3, and repeat after the next term change. | Migration pipeline logging (or a temporary log in `src/Scrape.js`). | Decision recorded in an ADR. |
| F1 | Favorites on the phone (bookmark control, favorites strip, "Saved on this phone" list; UI design 6.3 and 6.7). No account, no server. Works on today's architecture. | Nothing. | Existing `npm test` passes, UI checked at 390x844 and 320x568. |
| F2 | Historical and universal search, food identities and aliases. | Migration (Supabase, indefinite history), phase F0. | Search returns results in 300 ms or less (p95, warm) on production data. |
| F3 | Google sign-in and server favorites, merge of phone favorites. | Authentication spec, phase F2. | Section 4.2 merge tests pass. |
| F4 | Push: manifest fixes, service worker handlers, deep-link router, subscriptions, matching, outbox, dispatch. | Phase F3, migration pipeline. | Acceptance criteria below pass on one iPhone Home Screen app and one Android Chrome device. |
| F5 | Analytics and admin dashboard. | Phase F3 (phase F4 for notification metrics). | Dashboard shows aggregates and enforces the minimum count. |

Phase F3 supersedes `docs/adr/0003` (the decision that favorites and personal data stay off the server and the app has no accounts). Phases F0 to F2 are consistent with it. The authentication document owns the ADR that supersedes it (section 12.2 there), and it must exist before phase F3 starts; this design does not need its own. It covers server-held favorites and push subscriptions. The privacy notice and product rules in `AGENTS.md` are updated in the same change.

Each phase ships behind its own pull request into `main`, with tests written first, and does not require the later phases.

## 27. Acceptance Criteria

The feature is successful when each item below passes. Numbers apply to production on the free tier.

Phase F0:

- At least 21 consecutive days of `(itemOid, normalized name)` observations are stored for all halls, with at most 2 missing scrape days.
- A written report answers the four questions in 4.3 with counts.

Phase F1:

- A food can be saved and removed with one tap, and survives a full page reload and closing and reopening the installed app.
- A saved food that is in the loaded day data appears in the favorites strip on Menu, and a food not in that data does not.
- With 200 favorites saved, the "Saved on this phone" list renders in 200 ms or less, timed by hand in the preview (the test suite has no DOM) and pasted in the PR.
- No new network request is made by saving, listing or removing a favorite.
- Icon control meets 44px tap target and 4.5:1 contrast; no heart icon and no emoji are used.

Phase F2:

- Search works without authentication and returns first results in 300 ms or less (p95).
- Searching a name that exists in both upcoming data and history shows both groups.
- Normalization has unit tests for every step in 4.3, including that two names that differ only in a parenthetical do not match.

Phase F3:

- Favorites saved on a signed-out phone are in the account after sign-in, and a second device shows the same list within 5 s of opening.
- Deleting the account removes its favorites, notification preferences and push subscriptions within 60 s, verified by query; its reports and votes keep their counts with `user_id` null (authentication document, section 11).

Phase F4:

- Supported browsers receive a test alert while the app is closed, on both an Android Chrome device and an iPhone Home Screen app.
- Running the match step 3 times on the same stored data creates exactly 1 outbox row per (user, favorite, hall, date, meal).
- A user with 5 matching favorites across 2 halls on one service date receives 1 notification, and never more than 1 per day.
- Two overlapping workflow runs never send the same outbox row twice (claim with `FOR UPDATE SKIP LOCKED`, tested with 2 concurrent claims).
- A 410 response deactivates the subscription on the first occurrence and it is never retried; a 429 with `Retry-After` is honored.
- No alert is sent after its meal end (tested with a row whose expiry is 1 minute in the past), and the push `TTL` never exceeds seconds until expiry.
- Payload size is under 4 KB for 3 foods plus "and N more".
- Opening a notification routes to the intended hall, date and meal, or to a "That menu has passed" note, in 100% of the router test cases (valid, malformed, cross-origin, stale date).
- No alert text contains the words "safe", "allergen-free" or "free of" (tested over every template), and no template mentions allergens or ingredient changes.
- `manifest` has `id` and a description without "goals", and `tests/pwa.test.js` passes.
- Every `push` path ends in `showNotification` (tested, including a malformed payload).
- iPhone installed-app flow: sign-in inside the Home Screen app works and restores favorites; permission is requested only after a tap on "Allow notifications".
- Personal information remains private: an authenticated client query for another user's subscriptions, and any client `SELECT` on `push_subscriptions`, returns no rows.
- The 08:00 send starts within its 3 h tolerance (by 11:00) on 95% of scheduled days over a 30-day observation, or the tolerance is revised.
- Existing PWA functionality remains intact (existing `tests/pwa.test.js` cases pass).

Phase F5:

- "Most saved foods" lists no food with fewer than 5 distinct users.
- A non-owner account, signed in or not, receives no dashboard data.
- Product adoption and retention can be measured accurately: metric definitions are written and DAU, WAU, accounts and devices are distinct.

The system operates within verified free infrastructure allowances.

## 28. Product Growth Loop

```mermaid
flowchart TD
    A[Student discovers Oswego Dining] --> B[Searches for favorite food]
    B --> C[Saves food using Google OAuth]
    C --> D[Enables notifications]
    D --> E[Receives relevant food alert]
    E --> F[Returns to application]
    F --> G[Visits dining hall]
    G --> H[Reports or confirms availability]
    H --> I[Community menu becomes more accurate]
    I --> J[Students share and recommend the application]
    J --> A
```

Favorite food alerts should provide immediate individual value.

Community reporting should provide increasing collective value as adoption grows.

Both features should reinforce each other without requiring unnecessary social networking functionality.

## 29. Open Design Decisions

Decided in this spec (change only with a recorded reason): bookmark icon, phone-first favorites, v1 matching rule, one daily send at 08:00 ET for today's service date, 1 notification per user per day, no quiet hours, favorites-only alerts (the allergen and preference filters stay on the phone and do not affect alerts), TTL cap 12 h, retention table, minimum count 5.

Validate during development:

- Exact placement of favorite controls.
- Favorites screen navigation.
- Phase F0 results: whether to keep the `itemOid` branch of the matching rule.
- Whether the 3 h lateness tolerance matches observed GitHub Actions behavior.
- Whether lookahead beyond tomorrow is available from NetNutrition and worth scraping.
- Browser-specific installation instructions.
- Database storage consumption with indefinite history.
- GitHub Actions execution overhead.
- Current browser and provider compatibility, including Declarative Web Push support.

These decisions should be informed by actual application behavior and student usage.

## 30. Final Design Principle

Give students a meaningful reason to register, install the PWA and return regularly.

Favorite food alerts should solve a genuine everyday problem rather than function as an artificial engagement mechanism.

The application should become more useful through personalized notifications, more accurate through community participation and more valuable through measurable adoption.

Preserve the existing application's simplicity, visual identity, nutritional functionality and zero-cost architecture.
