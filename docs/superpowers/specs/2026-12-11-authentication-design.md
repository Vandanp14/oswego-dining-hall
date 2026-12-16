# Oswego Dining v2 - Authentication and Product Analytics Addendum

> **Order and status:** see [2026-12-16-v2-roadmap.md](2026-12-16-v2-roadmap.md). It says which step comes next and what is done; this document owns the design detail only.

**Depends on:** `2026-12-11-v2-migration-design.md` (Supabase PostgreSQL and hosting). This document and `2026-12-11-community-accuracy-design.md` are a pair. The community document owns the event model, retention table, thresholds and rate limits. This document refers to them and does not restate their values.

## 1. Design Decision

Google sign-in through Supabase Auth is the only identity model. It replaces the earlier Supabase Anonymous Authentication idea completely; no anonymous-identity path remains in either document.

The application will support persistent authenticated user identities while keeping contributors anonymous to other students (anonymous in display, not in the account).

Authentication serves three primary purposes:

- Improve the credibility of community reports and votes.
- Reduce duplicate voting and identity manipulation.
- Measure product adoption and retention in aggregate.

## 2. Authentication Requirements

- Use Google OAuth through Supabase Auth.
- Preserve unauthenticated menu browsing.
- Require authentication before submitting reports or votes.
- Maintain persistent sessions across application visits.
- Support the same user identity across devices.
- Provide sign-out and account deletion functionality.
- Request only the minimum Google OAuth scopes required for authentication (`openid`, `email`, `profile`).
- Do not request access to Gmail, Google Drive, contacts or other unrelated Google services.

Authentication must not become a requirement for accessing basic dining information.

## 3. Campus Affiliation and Credibility

Allow sign-in with any Google account.

Only accounts that are verified-Oswego count toward confirmation thresholds. An account is verified-Oswego when the Google ID token has `email_verified` true and `hd` equal to `oswego.edu`. Other Google accounts may report and vote, under lower limits, but their votes do not count toward thresholds. The thresholds, the 24-hour minimum account age and the rate limits are defined in the community document, sections 11.3 and 16.2.

Implementation requirements:

- A database trigger on `auth.identities` (insert and update, provider `google`) reads `email_verified` and `hd` from the identity's `identity_data`.
- The trigger writes the result to a campus-affiliation flag in the application profile. Only the trigger can write that flag.
- Never read `raw_user_meta_data` for this purpose. Users can write it.
- Never use a client-supplied email address, domain string or the `hd` request hint.
- Re-evaluate the flag on each sign-in.

Do not restrict registration to university email addresses.

Open items, tracked in the community document, section 25: confirm that SUNY Oswego's Google Workspace admin allows third-party OAuth apps; and confirm that `hd` appears in `identity_data`. Decided (owner, 2026-12-15): a verified account is Google `email_verified` true AND `hd` equal to `oswego.edu`; anyone with an oswego.edu account (students, staff and alumni alike) counts toward thresholds.

## 4. Authentication User Experience

Preserve the existing three-tab navigation.

Do not introduce a dedicated authentication tab.

Display a contextual authentication bottom sheet when an unauthenticated user attempts to:

- Submit an availability report ("Report a change").
- Report a substitution.
- Report an unlisted food.
- Confirm or dispute a community report ("Matches what I see", "Doesn't match").
- Flag a community item with "Report this item".

The authentication sheet should contain:

- A short explanation of community participation.
- A Continue with Google button.
- A public anonymity explanation: other students never see who reported or voted.
- A line that students with an `oswego.edu` Google account count toward confirmations, and other accounts can still report.
- An option to dismiss the sheet and continue browsing.

After successful authentication, return the user to their original interaction.

Provide account management (sign out, delete account) through the existing Help or About interface.

Reuse the existing light-only visual design system. Buttons are at least 44 px high and meet 4.5:1 contrast.

## 5. Public Anonymity

Authenticated users must remain anonymous to other students by default.

Do not publicly expose:

- Names.
- Email addresses.
- Google profile photographs.
- Authentication identifiers.
- Individual voting histories.
- Personal dietary information.

Community reports display timestamps, report content, confirmation counts and states without exposing contributor identities.

Authentication establishes accountability internally without introducing public social profiles.

## 6. Updated Architecture

```mermaid
flowchart TD
    USER[Student] --> PWA[Vercel PWA]

    PWA --> BROWSE[Unauthenticated Menu Browsing]
    PWA --> ACTION[Report or Vote]

    ACTION --> AUTH[Supabase Auth]
    AUTH --> GOOGLE[Google OAuth]
    GOOGLE --> AUTH

    AUTH --> SESSION[Authenticated Session]
    SESSION --> RPC[Secure Community RPC]

    RPC --> DB[(PostgreSQL)]

    DB --> USERS[User Profiles]
    DB --> REPORTS[Community Reports]
    DB --> VOTES[Report Votes]
    DB --> AEVENTS[Availability Events]
    DB --> PEVENTS[Product Events]

    PEVENTS --> ANALYTICS[Product Analytics]
    REPORTS --> AVAILABILITY[Availability Resolution]
    VOTES --> AVAILABILITY
    AVAILABILITY --> AEVENTS

    AVAILABILITY --> PWA
```

No separate authentication server or additional database provider is required.

## 7. Conceptual Data Model

### Supabase Auth Users

Use Supabase-managed authentication records as the canonical source of user identity.

Do not independently store Google passwords, OAuth access tokens or refresh tokens in application tables.

### User Profiles

Create a minimal application profile associated with the Supabase authentication identity.

Suggested fields:

- User ID.
- Account creation timestamp.
- Last active timestamp, updated at most once per day.
- Campus affiliation flag (verified-Oswego), written only by the trigger in section 3.
- Account status.
- Privacy notice version.
- Privacy notice acknowledgment timestamp, where applicable.

Avoid duplicating personal information already managed by the authentication provider unless necessary.

### Community Reports and Report Votes

Both reference an authenticated user ID. The ID is nullable, and account deletion sets it to null (section 11). The unique constraint is on report ID and user ID. Contributor identities are inaccessible through public queries. Full definitions: community document, section 15.

### Events

Two event tables exist, defined in the community document, section 15 ("Event Model"):

- `availability_events`: derived state history. Holds no user reference. Owned by the community document.
- `product_events`: first-party product interaction events. Owned by this document.

`product_events` fields:

- Event ID.
- Pseudonymous user reference (a keyed hash, never the Supabase user ID), only while within its retention period.
- Event type, from a fixed allowlist.
- Event timestamp.
- Relevant dining hall reference.
- Relevant meal reference.
- Relevant feature identifier.
- Restricted event metadata, validated against a schema.

Avoid unrestricted event payloads containing arbitrary personal information.

Retention for `product_events` and every other table is in the community document, section 19.1. This document sets no separate retention values.

### Contributor Statistics

Maintain internal counters only, derived from votes before the votes are deleted (community document, section 19.1).

Examples:

- Reports submitted.
- Reports receiving community support.
- Reports receiving disputes.
- Account age.
- Voting participation.

Use these statistics for credibility checks and moderation review, not for weighted voting.

Moderation history is internal. It is never exposed through public queries, contributor-facing screens or analytics exports. A contributor may see only a notice that one of their own items was removed.

Do not build per-student behavior profiles beyond what these counters and the credibility flag need.

## 8. Product Analytics

Introduce a lightweight first-party analytics system using the existing PostgreSQL database. Reports are aggregate only. No dashboard or export lists individual users.

### Adoption Metrics

- Total registered users.
- New registrations.
- Daily, weekly and monthly active users (counts).
- Returning users.
- Registration conversion rate (sign-in sheet shown versus sign-in completed).
- Cohort retention (aggregate).

### Community Metrics

- Unique contributors (count).
- Reports submitted.
- Votes submitted.
- Report confirmation rates.
- Report dispute rates.
- Time to first confirmation.
- Percentage of active users contributing observations.

These also feed the rollout gates in the community document, section 23.

### Product Usage Metrics

- Menu views.
- Dining hall selections.
- Meal selections.
- Feature usage.
- Food detail views.
- Chef usage.
- Community updates views.

Prefer aggregated food search statistics over storing identifiable individual search histories.

Do not collect raw searches containing potentially sensitive dietary or medical information.

Do not store personal dietary preferences, allergen filters or individual nutrition histories as part of analytics.

## 9. Analytics Design Constraints

Analytics must not interfere with application performance.

- Do not block menu rendering while recording analytics.
- Batch nonessential analytics events, at most one request per 30 seconds per session.
- Avoid recording every minor UI interaction.
- Use existing Vercel Web Analytics for aggregate traffic measurements where appropriate.
- Use first-party authenticated events only where persistent identity adds value that Vercel Web Analytics cannot.
- Avoid duplicating equivalent events across analytics systems.
- Rate-limit analytics submissions.
- Validate event types and metadata.
- Aggregate older events as set in the community document, section 19.1.
- Suspend nonessential work, including analytics writes, at 95% of free-tier storage; at 85% review retention first (migration document, section 14, Resource thresholds).

Do not introduce a separate paid analytics platform.

## 10. Contributor Credibility

Google sign-in provides more persistent identities but does not establish that every report is accurate.

Credibility rules are defined in the community document, section 11: observation timestamps, independent confirmations and disputes, freshness, conflicting observations and meal-period expiration.

Do not initially introduce:

- Public reputation scores.
- Leaderboards.
- Karma systems.
- Automatic vote weighting.
- Popularity-based food rankings.

Consider reputation-weighted credibility only after sufficient participation data exists and the approach can be evaluated for accuracy and fairness.

## 11. Security

- Enable Row Level Security on user-associated tables.
- Validate authenticated sessions for community writes.
- Restrict users to modifying their own permitted records.
- Calculate vote totals through trusted database operations.
- Never expose service-role credentials to the frontend.
- Prevent public queries from returning contributor identities.
- Validate OAuth redirect destinations.
- Use secure OAuth session handling.
- Implement server-side rate limiting, with the values in the community document, section 16.2.
- Provide administrative moderation controls, with the owner and response targets in the community document, section 16.3.
- Account deletion sets `user_id` to null on that account's reports and votes, keeps the aggregate counts, deletes the profile, contributor statistics, favorites, notification preferences and push subscriptions, and drops the user reference from `product_events` (community document, section 16.4). Deletion must not corrupt historical aggregates.

Review authentication and authorization behavior before enabling public community writes.

## 12. Privacy, Retention and Required Changes

### 12.1 Disclosures

Update the existing application privacy disclosures before introducing Google OAuth.

Clearly explain:

- What information is obtained during authentication (Google account ID, email, name; only a verified-Oswego flag is kept in the profile).
- Why persistent identities are required.
- What product analytics are collected.
- Which information remains private.
- How community reports are displayed.
- How users can delete their accounts.
- How long identifiable information is retained (community document, section 19.1).

State that Oswego Dining is unofficial and that community reports are not verified by the dining hall or SUNY Oswego Auxiliary Services.

FERPA does not apply, because the application is not run by the university and holds no education records. Do not claim FERPA coverage or compliance. Some users may be under 18, so keep the notice in plain language and collect the minimum.

Do not sell or share user information for advertising purposes.

Do not introduce unnecessary third-party tracking.

### 12.2 Supersedes Existing Decisions

This design supersedes:

- `docs/adr/0003` (no per-user state).
- The migration document's no-accounts statement (`2026-12-11-v2-migration-design.md`, section 13: "adds no user accounts"), which this design overrides.
- The `AGENTS.md` product description lines "no per-user settings and no write actions".

This document owns the one new ADR that supersedes `docs/adr/0003`; the favorites and push document points here and does not require its own. The ADR is required before implementation. It records the move to accounts, the reason (community credibility), the data kept (including server-held favorites, notification preferences and push subscriptions), and the rollback path (disable community writes, keep browsing).

### 12.3 Copy to Update Before Launch

- About sheet, Privacy entry (`web/index.html`, currently "No accounts and no cookies..."). Supabase Auth keeps its session in browser storage, so do not claim "no cookies" or "no storage" without checking.
- `COMPLIANCE.md` privacy row (currently "Privacy: no accounts, no cookies, anonymous counts via Vercel Web Analytics...").
- The first-visit notice.
- The About sheet's data-source and accuracy text, for the unofficial disclaimer.
- The accessibility statement and `COMPLIANCE.md`, for the new controls.
- `THIRD_PARTY_NOTICES.md`, for new icons.
- `AGENTS.md`, for the product description and product rules.

Retention values are in the community document, section 19.1.

## 13. Free Infrastructure Requirement

Continue using the existing proposed infrastructure:

- Supabase Auth Free.
- Supabase PostgreSQL Free.
- Existing Vercel hosting.
- Existing GitHub Actions workflows.
- Existing frontend.
- Existing Gemini integration.

Verify current Google OAuth configuration requirements, Supabase authentication limits, database allowances and applicable provider policies before deployment.

Google OAuth requirements to confirm:

- The consent screen needs a privacy policy URL, a homepage and a verified domain.
- While the consent screen is in Testing mode, the app is capped at 100 users, so publish it to production before launch.
- SUNY Oswego's Google Workspace admin must allow third-party OAuth apps for `oswego.edu` accounts.

Do not enable paid overages or automatically upgrade service plans.

Prioritize basic menu functionality and community operations over optional analytics when resource limits are approached.

## 14. Acceptance Criteria

The authentication design is successful when each of these passes:

- A signed-out user can load and browse every menu and tab with no sign-in prompt (automated test).
- Signing in with Google works, and the user returns to the control they tapped (automated end-to-end test).
- A signed-out report or vote attempt creates no database row (automated test).
- The same account on two devices shows the same identity and votes.
- A second vote from the same account on a report changes or withdraws the first; it never adds a count (automated test).
- No public API response contains a user ID, name, email or photo (automated test of every public query).
- An account with `email_verified` true and `hd` of `oswego.edu` is flagged verified-Oswego. Accounts with `hd` missing or different, or `email_verified` false, are not. Writing `raw_user_meta_data` with a fake domain does not change the flag (automated test of the trigger).
- A non-verified account's vote leaves C and D unchanged (automated test).
- Sign-out ends the session. Account deletion nulls `user_id` on that account's reports and votes, keeps their counts, removes the profile, favorites, notification preferences and push subscriptions (automated test).
- Daily, weekly and monthly active user counts, and registration conversion, can be read from aggregate queries with no per-user rows.
- Analytics requests do not delay first menu render: the render time with analytics enabled is within 50 ms of disabled, measured at 390 by 844.
- All functionality operates within verified free infrastructure allowances.

## 15. Final Design Principle

Authentication exists to improve accountability and data quality, and to measure adoption in aggregate.

It must not introduce unnecessary friction or transform Oswego Dining into a social media platform.

Maintain public anonymity, persistent internal identities and minimal personal data collection.
