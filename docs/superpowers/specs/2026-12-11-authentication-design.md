# Oswego Dining v2 - Authentication and User Intelligence Addendum

## 1. Design Decision

Replace the previously proposed Supabase Anonymous Authentication system with Google OAuth through Supabase Auth.

The application will support persistent authenticated user identities while maintaining public anonymity for community contributions.

Authentication serves four primary purposes:

- Improve the credibility of community reports and votes.
- Reduce duplicate voting and identity manipulation.
- Establish a persistent application user base.
- Enable meaningful product adoption and retention analytics.

## 2. Authentication Requirements

- Use Google OAuth through Supabase Auth.
- Preserve unauthenticated menu browsing.
- Require authentication before submitting reports or votes.
- Maintain persistent sessions across application visits.
- Support the same user identity across devices.
- Provide sign-out and account deletion functionality.
- Request only the minimum Google OAuth scopes required for authentication.
- Do not request access to Gmail, Google Drive, contacts or other unrelated Google services.

Authentication must not become a requirement for accessing basic dining information.

## 3. Campus Affiliation

Allow registration using Google accounts.

Where supported by verified authentication claims, identify accounts associated with the `oswego.edu` email domain.

Maintain an internal campus affiliation attribute.

Campus affiliation must not be determined solely from a client-supplied email address or unverified domain string.

Campus affiliation may support future moderation and credibility features.

Do not initially restrict application registration exclusively to university email addresses.

## 4. Authentication User Experience

Preserve the existing three-tab navigation.

Do not introduce a dedicated authentication tab.

Display a contextual authentication bottom sheet when an unauthenticated user attempts to:

- Submit an availability report.
- Report a substitution.
- Report an unlisted food.
- Upvote a community report.
- Downvote a community report.

The authentication sheet should contain:

- A short explanation of community participation.
- A Continue with Google button.
- A public anonymity explanation.
- An option to dismiss the sheet and continue browsing.

After successful authentication, return the user to their original interaction.

Provide account management through the existing Help or settings interface.

Reuse the existing visual design system.

## 5. Public Anonymity

Authenticated users must remain anonymous to other students by default.

Do not publicly expose:

- Names.
- Email addresses.
- Google profile photographs.
- Authentication identifiers.
- Individual voting histories.
- Personal dietary information.

Community reports should display timestamps, report content, confirmation counts and credibility states without exposing contributor identities.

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
    DB --> EVENTS[Product Events]

    EVENTS --> ANALYTICS[Product Analytics]
    REPORTS --> AVAILABILITY[Availability Resolution]
    VOTES --> AVAILABILITY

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
- Last active timestamp.
- Campus affiliation status.
- Account status.
- Privacy notice version.
- Privacy notice acknowledgment timestamp, where applicable.

Avoid duplicating personal information already managed by the authentication provider unless necessary.

### Community Reports

Associate each report with an authenticated user ID.

Contributor identities must remain inaccessible through public report queries.

### Report Votes

Associate each vote with an authenticated user ID.

Enforce a unique constraint on report ID and user ID.

Users may change or withdraw their own votes.

### Product Events

Store selected first-party product interaction events.

Suggested fields:

- Event ID.
- Pseudonymous user reference, when appropriate.
- Event type.
- Event timestamp.
- Relevant dining hall reference.
- Relevant meal reference.
- Relevant feature identifier.
- Restricted event metadata.

Avoid unrestricted event payloads containing arbitrary personal information.

### Contributor Statistics

Maintain derived contributor statistics where useful.

Examples:

- Reports submitted.
- Reports receiving community support.
- Reports receiving disputes.
- Account age.
- Voting participation.
- Moderation history.

Initially use these statistics for analysis and moderation rather than weighted voting.

## 8. Product Analytics

Introduce a lightweight first-party analytics system using the existing PostgreSQL database.

### Adoption Metrics

- Total registered users.
- New registrations.
- Daily active users.
- Weekly active users.
- Monthly active users.
- Returning users.
- Registration conversion rate.
- Cohort retention.

### Community Metrics

- Unique contributors.
- Reports submitted.
- Votes submitted.
- Report confirmation rates.
- Report dispute rates.
- Time to first confirmation.
- Contribution frequency.
- Percentage of active users contributing observations.

### Product Usage Metrics

- Menu views.
- Dining hall selections.
- Meal selections.
- Feature usage.
- Search usage.
- Food detail views.
- Chef usage.
- Community updates views.

Prefer aggregated food search statistics over storing identifiable individual search histories.

Do not collect raw searches containing potentially sensitive dietary or medical information by default.

Do not store personal dietary preferences or individual nutrition histories as part of analytics.

## 9. Analytics Design Constraints

Analytics must not interfere with application performance.

- Do not block menu rendering while recording analytics.
- Batch nonessential analytics events where practical.
- Avoid recording every minor UI interaction.
- Use existing Vercel Web Analytics for aggregate traffic measurements where appropriate.
- Use first-party authenticated events only where persistent identity adds meaningful analytical value.
- Avoid duplicating equivalent events across analytics systems.
- Rate-limit analytics submissions.
- Validate event types and metadata.
- Aggregate older events to reduce database consumption.
- Disable nonessential analytics collection when free-tier capacity is constrained.

Do not introduce a separate paid analytics platform.

## 10. Contributor Credibility

Google OAuth provides more persistent identities but does not establish that every report is accurate.

Continue using:

- Observation timestamps.
- Independent confirmations.
- Independent disputes.
- Report freshness.
- Conflicting observations.
- Meal-period expiration.

Collect contributor statistics to support future credibility improvements.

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
- Implement server-side rate limiting.
- Provide administrative moderation controls.
- Prevent account deletion from corrupting historical aggregate statistics.

Review authentication and authorization behavior before enabling public community writes.

## 12. Privacy and Data Retention

Update the existing application privacy disclosures before introducing Google OAuth.

Clearly explain:

- What information is obtained during authentication.
- Why persistent identities are required.
- What product analytics are collected.
- Which information remains private.
- How community reports are displayed.
- How users can delete their accounts.
- How long identifiable information is retained.

Separate operational identity records from aggregate historical analytics.

Establish configurable retention periods for identifiable product events.

Preserve long-term aggregate statistics where they no longer identify individual users.

Do not sell or share user information for advertising purposes.

Do not introduce unnecessary third-party tracking.

## 13. Free Infrastructure Requirement

Continue using the existing proposed infrastructure:

- Supabase Auth Free.
- Supabase PostgreSQL Free.
- Existing Vercel hosting.
- Existing GitHub Actions workflows.
- Existing frontend.
- Existing Gemini integration.

Verify current Google OAuth configuration requirements, Supabase authentication limits, database allowances and applicable provider policies before deployment.

Do not enable paid overages or automatically upgrade service plans.

Prioritize basic menu functionality and community operations over optional analytics when resource limits are approached.

## 14. Acceptance Criteria

The authentication design is successful when:

- Students can browse menus without registering.
- Students can authenticate using Google.
- Authenticated students can submit reports and votes.
- Users retain their identities across devices.
- Duplicate votes from the same account are prevented.
- Public reports do not expose personal identities.
- Campus affiliation is determined using verified information.
- Product adoption and retention can be measured.
- Users can sign out and delete their accounts.
- Analytics do not materially degrade application performance.
- All functionality operates within verified free infrastructure allowances.

## 15. Final Design Principle

Authentication exists to improve accountability, data quality and understanding of application adoption.

It must not introduce unnecessary friction or transform Oswego Dining into a social media platform.

Maintain public anonymity, persistent internal identities and minimal personal data collection.
