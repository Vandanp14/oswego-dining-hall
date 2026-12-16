# Security

## Reporting a problem

Please report security problems privately by email to vpatel4@oswego.edu, not in a public issue. Include what you found, how to reproduce it, and what it affects. You will get a reply within a few days.

## Scope

- The web app at https://oswego-dining.vercel.app and the code in this repository.
- The read-only API (`api/read.js` and the Apps Script `GET /exec` actions).

Out of scope: SUNY Oswego systems and the dining hall's NetNutrition site. Report problems with those to the university.

## How secrets are handled

No keys are stored in this repository. The Gemini key lives only in Apps Script Script Properties. Deploy credentials live in GitHub Actions secrets. The full history was scanned with gitleaks before the repository was made public.
