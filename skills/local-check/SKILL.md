---
name: local-check
description: Find what's missing for a kind of local business in an area. Scans what Google Maps reviews say (free tier), sorts it into praised, complained about and never mentioned, and (optionally, paid) asks people nearby what matters and what they can't get through the Flashpoint MCP. Use when someone asks what an area needs, where to open, or what locals want from a kind of place.
---

# Local Check

Run everything from this repo's root with the `npm run scan` command. It prints JSON and saves a Markdown brief under `runs/`.

## Steps

1. **Review themes (free tier).** `npm run scan -- "<kind of place>" "<area>"`
   One Google Maps search with review insights, sorted into themes. Needs `MAPS_MODE=live` and `GOOGLE_MAPS_API_KEY`. The first 5,000 scans a month are free.
2. **Ask locals (paid).** `npm run scan -- "<kind of place>" "<area>" --field [--themes hours,seating] [--audience "who to ask"]`
   Drafts one survey, runs it with synthetic respondents near the area on Flashpoint, and scores each theme. About 1.60 USDC. Needs `FLASHPOINT_MODE=live` and `WALLET_PRIVATE_KEY`. **Ask the user before running this step**, and say what it costs.

Load env vars with `node --env-file=.env.local node_modules/.bin/tsx scripts/scan.ts "<kind of place>" "<area>"` if they are in `.env.local`.

Theme ids: price, wait, seating, work, hours, staff, quality, options, family, vibe, clean, ordering, parking.

## Reading the result

- `themes.covered[]`: themes the reviews mention, with `tone` (praised, mixed, complained) and `mentions`. `themes.quiet[]`: themes the reviews never mention.
- `verdict.themes[]`: `importance` and `satisfied` (% rating 4 or 5), `gap` in points, and `label_gap` (big, some, covered), set by the app from those numbers. Biggest gap first.
- Lead your answer with the biggest gap and any big gap the reviews never mentioned. Say whether answers came from synthetic or real people.

## Never

- Never paste Google's review summary into another model, a file or a message. Google's terms don't allow storing it or letting a model keep it. Link to places instead.
- Never confirm a Flashpoint quote or recruit real people. The command only asks for synthetic answers.
- Never present demo output (Harbor Flats, Millbrook) as a real place.
