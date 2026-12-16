# 0003. Same goals for everyone; remove Priorities and Chef redo

- Status: Proposed
- Date: 2026-10-23
- Deciders: Vandan (owner)

## Context

The app is opening up to a large share of Oswego students. Goals (`GOALS`) and hall (`LAST_UNIT`) are single Script Properties, so one student saving goals changes every student's Picks and Chef. Chef redo overwrites the one shared plate for a meal and spends a Gemini call plus UrlFetch from the quota the scraper uses ([0002](0002-scrape-two-days-with-fetch-budget.md)). Neither scales past a handful of users.

Options considered: add accounts and per-user goals stored server-side (needs auth, per-user storage, per-user ranking); store goals on each phone and rank on the phone; or one shared set of default goals, ranked once on the server.

## Decision

We will use the owner's defaults (1,400 kcal, 160 g protein, 50 g net carbs, 62 g fat) for everyone. We will remove the Priorities tab, the Chef redo button, and the `savePriorities`, `redoChef` and `setHall` write actions. Chef plans run on the timer only. The hall stays remembered per phone in localStorage.

## Consequences

- Picks and Chef become identical for all students. They're precomputed once, so they can be cached anywhere.
- The read path no longer has any write actions, and Gemini cost is fixed per meal, not per user.
- There's no personalisation. Students with different targets use the Menu tab. Per-phone goals with on-device ranking remain a possible later step, at the cost of moving ranking to the client.
- The Picks title becomes "Protein Picks" with a line naming the goals it ranks for, so the fixed target is explicit.
