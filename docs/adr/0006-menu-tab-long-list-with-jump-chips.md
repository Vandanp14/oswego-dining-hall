# 0006. Menu tab: one long list with station jump chips

- Status: Proposed
- Date: 2026-10-23
- Deciders: Vandan (owner)

## Context

Replacing NetNutrition's click-through menu is half the app's value. Students usually come to check one station ("what's at the grill?"), but they also want to see the whole meal. The scraper already records each item's station.

Options mocked up:
- **A. Accordion.** Stations collapsed; each shows a count and its top-protein item.
- **B. Long list with jump chips.** Every station open; sticky headers; a chip row that jumps to a station and highlights the one in view.
- **C. One station at a time.** Chips act as a filter.

The owner first picked A, then asked which one is the modern pattern. B is what DoorDash, Uber Eats, Chipotle and Starbucks use. Accordions read as settings or FAQ screens and hide food behind taps. C hides the rest of the meal.

## Decision

We will build B. A station with more than 5 items shows its top 5 by protein, then a "Show all N" row that expands in place. Stations follow NetNutrition's order, items are sorted by protein inside a station, and the Menu tab replaces All Foods.

## Consequences

- Food is visible with no taps, and one tap on a chip gets you to any station.
- Pages are longer. The top-5 cap keeps big stations like Salad Bar from dominating.
- Scroll-linked chip highlighting needs care (IntersectionObserver, reduced-motion jump instead of smooth scroll).
- The payload must carry station order, which the scrape knows at discovery time.
