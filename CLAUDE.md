# CLAUDE.md

@AGENTS.md

## Always work on a branch — `main` is deployment

`main` is the live app. A merge into it redeploys Vercel and Apps Script. Before editing anything:

1. `git checkout main && git pull`
2. `git checkout -b <feat|fix|docs|chore>/<short-name>`
3. Commit on that branch, push it, and open a PR into `main`.

Never commit or push to `main` directly. Never merge without the user's approval. Don't run `vercel deploy --prod`, `clasp push` or `clasp deploy` unless the user asks.
