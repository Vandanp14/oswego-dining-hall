# Oswego Dining v2 - Favorite Foods and Push Notifications Design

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

## 4. Favorite Foods

### 4.1 Saving Favorites

Allow students to save individual foods directly from the existing food detail interface.

Introduce a heart icon or equivalent favorite control.

Example:

    Buffalo Chicken Wings                 ♡

    32g protein · 4g net carbs · 420 cal

    [Existing nutritional information]

    Notify me when this food returns

Selecting the favorite control should save the food to the student's account.

If the student is not authenticated, display the existing contextual Google OAuth sheet.

After authentication, resume the original favorite-saving action.

### 4.2 Persistent Favorites

Favorites must be associated with the authenticated user rather than an individual browser session.

Students should retain their favorites when:

- Switching devices.
- Signing out and signing back in.
- Reinstalling the PWA.
- Clearing browser storage.
- Accessing the application from another supported browser.

### 4.3 Food Identity

Favorites should reference stable internal food identities rather than individual daily menu entries.

A student saving Buffalo Chicken Wings should receive relevant alerts whenever that food appears again.

Account for:

- Changing NetNutrition identifiers.
- Minor food name variations.
- Different dining hall locations.
- Updated recipe versions.
- Changes in nutritional information.

Do not automatically merge materially different foods based solely on similar names.

Use deterministic food identity resolution rather than AI-based matching.

## 5. Universal Food Search

Introduce search across all dining halls, meal periods and available upcoming dates.

Students should be able to search for a food without manually selecting each dining hall.

Example:

    Search: Chicken Wings

    UPCOMING MENUS

    Buffalo Chicken Wings
    Today · Cooper · Dinner

    BBQ Chicken Wings
    Tomorrow · Lakeside · Lunch

    Buffalo Chicken Wings
    Sunday · Pathfinder · Dinner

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

Search must remain available without authentication.

## 6. Favorites Interface

Preserve the existing Menu, Picks and Chef navigation.

Initially provide access to favorites through the account interface and contextual food controls.

A dedicated Favorites screen may be introduced without adding another primary navigation tab.

Example:

    YOUR FAVORITES

    Buffalo Chicken Wings
    Tomorrow · Cooper · Dinner
    Notifications enabled

    Balsamic Grilled Chicken
    Today · Cooper · Lunch
    Notifications enabled

    Chicken Parmesan
    Not on upcoming menus
    Notifications enabled

Each saved food should display:

- Food name.
- Next known appearance.
- Dining hall.
- Meal period.
- Notification preference.
- Current reported availability, where applicable.

Allow users to remove favorites and independently enable or disable notifications.

Saving a favorite must not require granting notification permission.

## 7. Notification Experience

### 7.1 Initial Notification Type

The first release should support favorite food alerts.

Example:

    OSWEGO DINING

    Your favorite is back!

    Buffalo Chicken Wings are listed for
    dinner at Cooper tomorrow.

    Tap to view the menu.

Notifications should open the relevant dining hall, date and meal directly.

Avoid sending users to a generic application homepage.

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

Other categories should remain optional and be introduced based on actual demand.

## 8. Browser and PWA Support

Use standards-based Web Push rather than native application notifications.

The application already operates as a PWA and has an existing service worker.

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

## 9. Notification Permission Flow

Do not request notification permission immediately when users open the application.

Request permission only after a meaningful user action.

Recommended flow:

1. Student discovers a favorite food.
2. Student saves the food.
3. Student authenticates with Google if necessary.
4. Student selects Enable food alerts.
5. Application checks notification compatibility.
6. Application explains the benefit of notifications.
7. Student explicitly grants browser notification permission.
8. Application registers the push subscription.
9. Subscription is associated with the authenticated account.

If permission is denied:

- Preserve the saved favorite.
- Continue supporting normal menu browsing.
- Display upcoming appearances within the application.
- Do not repeatedly prompt the user.
- Provide instructions for changing notification permissions if requested.

## 10. iPhone Installation Experience

On supported iPhones and iPads, Web Push requires the application to be installed as a Home Screen web app.

When a user attempts to enable notifications from a regular browser tab, display a contextual installation guide.

Example:

    Never miss your favorite food

    Add Oswego Dining to your Home Screen
    to receive food alerts.

    1. Open the browser's Share menu.
    2. Select Add to Home Screen.
    3. Open Oswego Dining from your Home Screen.
    4. Enable food alerts.

    No App Store download required.

Adapt the instructions to the user's supported browser and operating system.

Do not display installation prompts to users whose existing browser environment already supports notifications.

PWA installation should be encouraged through useful functionality rather than intrusive banners.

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

    DB --> MATCHER[Favorite Food Matching Engine]
    MATCHER --> OUTBOX[Notification Outbox]
    OUTBOX --> DISPATCHER[Node.js Web Push Dispatcher]

    DISPATCHER --> PUSH[Browser Push Services]
    PUSH --> SW[PWA Service Worker]
    SW --> NOTIFICATION[Device Notification]
    NOTIFICATION --> PWA
```

The system should reuse the existing proposed infrastructure.

No continuously running notification server is required.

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
| Notification dispatch | Node.js web-push package |
| Background notification handling | Existing service worker |
| Product analytics | PostgreSQL and existing Vercel Analytics |

Target recurring infrastructure cost: $0.

Do not introduce Firebase, OneSignal, Twilio or another external notification provider unless a demonstrated requirement cannot be met by the existing architecture.

## 13. Conceptual Data Model

### User Favorites

Table: `user_favorites`

Suggested fields:

- Favorite ID.
- User ID.
- Food item ID.
- Created timestamp.
- Notifications enabled.
- Optional dining hall preference.
- Optional meal period preference.

Enforce uniqueness for the relevant user and food combination.

### Push Subscriptions

Table: `push_subscriptions`

Suggested fields:

- Subscription ID.
- User ID.
- Push endpoint.
- Public encryption key.
- Authentication secret.
- Created timestamp.
- Last successful delivery timestamp.
- Last failure timestamp.
- Active status.

Support multiple subscriptions per user to accommodate multiple devices.

Push subscription information must remain private and inaccessible to other users.

### Notification Preferences

Table: `notification_preferences`

Suggested fields:

- User ID.
- Favorite food alerts enabled.
- Meal reminders enabled.
- Availability alerts enabled.
- Quiet hours.
- Preferred timezone.
- Updated timestamp.

Only expose notification categories that are actually implemented.

### Notification Outbox

Table: `notification_outbox`

Suggested fields:

- Notification ID.
- User ID.
- Notification type.
- Food item reference.
- Menu occurrence reference.
- Scheduled delivery timestamp.
- Expiration timestamp.
- Deduplication key.
- Delivery status.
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

Run the matching engine after successful menu synchronization.

The matching engine should:

1. Identify newly discovered or meaningfully changed menu occurrences.
2. Find matching user favorites.
3. Evaluate notification preferences.
4. Check whether the notification has already been generated.
5. Create eligible notification outbox records.
6. Dispatch pending notifications.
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

Use deterministic deduplication keys based on:

- User identity.
- Notification type.
- Stable food identity.
- Dining hall.
- Service date.
- Meal period.

Example:

    user_123:favorite:food_456:cooper:2026-12-14:dinner

Enforce uniqueness at the database level.

Support legitimate new notifications when:

- A food appears during a different meal.
- A food appears on a different service date.
- A meaningful availability change occurs.
- A previously canceled menu occurrence is restored.

Avoid duplicate delivery during concurrent workflows or retry operations.

Recognize that exactly-once external push delivery cannot be guaranteed in every failure scenario.

## 16. Notification Dispatch

Use the Node.js `web-push` package with VAPID credentials.

Store private VAPID credentials securely in server-side environment variables or GitHub Actions secrets.

Never expose private VAPID keys to the frontend.

The dispatcher should support:

- Bounded concurrency.
- Batch processing.
- Retry with exponential backoff.
- Notification expiration.
- Invalid subscription cleanup.
- Temporary failure handling.
- Structured delivery logs.

Remove or deactivate subscriptions when the push service indicates that they are permanently invalid.

Do not repeatedly retry permanently failed subscriptions.

Do not send expired food alerts after the relevant meal has ended.

## 17. Service Worker Integration

Extend the existing service worker rather than introducing a competing service worker.

Support:

- Push event handling.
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

Review the existing service worker implementation before making changes.

Ensure service worker updates do not unnecessarily invalidate existing subscriptions.

## 18. Scheduling Strategy

Reuse the existing proposed GitHub Actions scraper workflow.

After a successful scrape:

    Scrape menus
        -> Validate results
        -> Update PostgreSQL
        -> Publish official menu snapshots
        -> Match favorite foods
        -> Create notification records
        -> Dispatch eligible notifications

If notification processing fails, official menu publication must remain successful.

Notification failures should not cause valid scraped data to be rolled back.

A separate scheduled notification workflow may be introduced if delayed reminders or retry processing require it.

GitHub Actions scheduling is best-effort and may experience delays.

Do not promise exact notification delivery times.

## 19. Community Availability Integration

Favorite food alerts should eventually integrate with community reporting.

Example lifecycle:

1. Chicken wings appear on tomorrow's published menu.
2. Interested students receive a favorite food alert.
3. Students visit the dining hall.
4. Students confirm that chicken wings are being served.
5. Other students see the recent confirmation.
6. Chicken wings run out.
7. Students report the change.
8. Interested users may receive an optional availability update.

Community-driven notifications should require meaningful and sufficiently recent evidence.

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

    Quiet hours
    10:00 PM - 8:00 AM

    Manage device notifications

Users must be able to:

- Enable or disable all notifications.
- Disable notifications for individual favorites.
- Manage notification categories.
- Unsubscribe individual devices.
- Delete their account and associated subscriptions.

Quiet hours must not cause outdated food alerts to be delivered after the relevant meal.

Use conservative notification frequency limits to prevent fatigue.

## 21. Product Analytics

Instrument the feature from the initial release.

The primary purpose is to understand whether personalized food alerts improve adoption and retention.

### Adoption Metrics

- Total registered accounts.
- Verified Oswego email accounts.
- Daily active users.
- Weekly active users.
- Monthly active users.
- New registrations.
- Registration conversion rate.

### Favorites Metrics

- Users with at least one saved favorite.
- Total saved favorites.
- Average favorites per participating user.
- Most frequently saved foods in aggregate.
- Favorite food feature adoption rate.

### Notification Metrics

- Unique notification subscribers.
- Active device subscriptions.
- Notification permission acceptance rate.
- Notifications attempted.
- Notifications accepted by push services.
- Notification failures.
- Notification clicks.
- Notification-driven application visits.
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
- Verified campus-affiliated accounts.
- Favorite food adoption.
- Notification subscription growth.
- Notification click-through metrics.
- User retention cohorts.
- Most frequently saved foods.
- Community participation.
- Notification delivery failures.
- Database storage usage.
- Infrastructure quota utilization.

Display aggregate metrics by default.

Avoid exposing individual dietary preferences or unnecessary personal information.

The dashboard should support date range selection and consistent metric definitions.

Preserve reliable aggregate statistics that can support future portfolio descriptions, resume claims and presentations to university stakeholders.

## 23. Privacy and Security

Favorite foods may reveal personal dietary preferences.

Treat favorites and notification subscriptions as private account data.

Requirements:

- Use Row Level Security.
- Restrict users to accessing their own favorites and preferences.
- Restrict push subscription access to authorized operations.
- Never expose subscription endpoints publicly.
- Never expose private VAPID credentials.
- Request only necessary Google OAuth scopes.
- Do not collect precise location information.
- Do not collect unrelated Google account information.
- Do not sell or share personal data for advertising.
- Provide account deletion and notification unsubscribe functionality.
- Update the application privacy notice.
- Define retention periods for identifiable analytics and delivery logs.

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

Verify current provider quotas and acceptable-use policies before deployment.

Do not enable paid overages.

Resource priorities:

1. Official menu collection and browsing.
2. Authentication and account functionality.
3. Community reporting and voting.
4. Favorite food notifications.
5. Optional analytics processing.
6. Additional notification categories.

When approaching infrastructure limits, reduce or suspend optional processing rather than introducing unexpected charges.

The system must degrade gracefully when notification delivery is unavailable.

## 25. Initial Release Scope

The initial release should include:

- Google OAuth authentication.
- Persistent saved favorites.
- Universal food search.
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
- Basic adoption and retention analytics.

Defer:

- Community-triggered push notifications.
- Daily menu digests.
- Advanced meal reminders.
- Personalized recommendation notifications.
- Complex notification scheduling.
- Predictive food availability alerts.

## 26. Acceptance Criteria

The feature is successful when:

- Students can browse and search menus without authentication.
- Students can save favorites using Google authentication.
- Favorites persist across devices.
- Supported browsers can receive notifications while the website is closed, subject to platform behavior.
- iPhone users receive appropriate Home Screen installation guidance.
- Students receive relevant alerts when saved foods appear on upcoming menus.
- Repeated scraper runs do not generate duplicate alerts.
- Notifications open the correct dining hall and meal.
- Expired alerts are not delivered.
- Users can unsubscribe easily.
- Personal information remains private.
- Existing PWA functionality remains intact.
- Product adoption and retention can be measured accurately.
- The system operates within verified free infrastructure allowances.

## 27. Product Growth Loop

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

## 28. Open Design Decisions

Validate during development:

- Exact placement of favorite controls.
- Favorites screen navigation.
- Food identity matching behavior.
- Default notification timing.
- Notification frequency limits.
- Quiet hour defaults.
- Notification expiration rules.
- Browser-specific installation instructions.
- Analytics retention periods.
- Database storage consumption.
- GitHub Actions execution overhead.
- Current browser and provider compatibility.

These decisions should be informed by actual application behavior and student usage.

## 29. Final Design Principle

Give students a meaningful reason to register, install the PWA and return regularly.

Favorite food alerts should solve a genuine everyday problem rather than function as an artificial engagement mechanism.

The application should become more useful through personalized notifications, more accurate through community participation and more valuable through measurable adoption.

Preserve the existing application's simplicity, visual identity, nutritional functionality and zero-cost architecture.