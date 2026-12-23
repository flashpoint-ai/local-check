# Local Check

**Find out what your neighborhood is missing before you sign the lease.**

**[Try the live demo](https://local-check.vercel.app)** (made-up data, no keys, no spend)

## The problem

You're deciding where or what to open, so you read reviews of the places already there. But reviews only cover what exists. Nobody writes one about the late-night coffee shop that isn't there, so the biggest opening in the neighborhood never shows up.

## A better way

You know what people nearby want and can't get, in their own words. You pick the location, the menu or the hours because locals told you, and you have one page to show your partner, landlord or lender.

## How Local Check gets you there

1. **Scan the reviews.** Pick a kind of place and an area, like "coffee shops in Durham, NC". Google Maps summarizes what reviews say across the matching places.
2. **See the themes.** Plain rules sort them into what people praise, what they complain about, and what nobody mentions.
3. **Ask locals what's missing.** The app writes a short survey. AI personas take it first, as a dry run. Then you get a quote to ask real people nearby. You approve it before anything is spent on them.

It works for a new location, a pop-up, a menu change, a franchise territory or an event.

## Example output

**This is the demo, with made-up data.** The neighborhood, the coffee shops, the reviews and the answers are all fictional. No real locals were asked.

| What to fix | Say it matters a lot | Say nearby places deliver | Gap | In the reviews |
| --- | --- | --- | --- | --- |
| **Opening hours** | 68% | 19% | 49 points | Never mentioned |
| Room to sit or stay | 61% | 28% | 33 points | Complaints |
| Dietary choices | 44% | 27% | 17 points | Never mentioned |

The biggest gap is one the reviews never mention. That's what this app is built to catch.

![Demo: how much locals care about each theme, and how well nearby places deliver](docs/screenshot-gaps.png)

## Next steps

### What works now, and what needs a key

| | What you get | What you need |
| --- | --- | --- |
| **Now** | A demo with a made-up neighborhood | Nothing |
| **Paste one key** | A real scan of any area: what reviews praise, what they complain about, what nobody mentions, and a survey ready to run | A Google Maps key with the [agent tools](https://developers.google.com/maps/ai/maps-experience-agent-tools) turned on. The first 5,000 scans a month are free |
| **Ask locals** | How much each theme matters, and how well nearby places deliver | A [Flashpoint](https://docs.flashpoint.ai) wallet with a little USDC, and `FLASHPOINT_MODE=live`. About 1.60 USDC a run. Real locals cost extra, at a price you approve first |

Copy `.env.example` to `.env.local`, paste your key after `GOOGLE_MAPS_API_KEY=`, run `npm run dev` and click **Scan reviews**. A pasted key works on your own computer. On a public URL like Vercel you turn it on yourself, because anyone with the link could use it.

### Run it on your computer

You need Node.js 20 or newer.

```bash
git clone https://github.com/flashpoint-ai/local-check.git
cd local-check
npm install
npm run dev
```

Open http://localhost:3000 and click **Scan reviews**.

Check the whole flow from the command line (demo mode, no spend):

```bash
npm test
```

Or run it as a tool your own agent can call. It prints JSON and saves the brief as Markdown in `runs/`:

```bash
npm run scan -- "coffee shops" "Durham, NC"                          # free: review themes
npm run scan -- "gyms" "Austin, TX" --field                          # + ask locals (paid)
npm run scan -- "gyms" "Austin, TX" --field --themes hours,price --audience "Adults in central Austin who work out weekly"
```

It never asks for a real-panel quote. `GET /api/scan?business=coffee+shops&area=Durham,+NC` returns the free theme board as JSON from a deployed app.

#### Use it as a Claude skill

This repo ships a Claude Code skill at `skills/local-check/SKILL.md`. Copy it into `.claude/skills/` (`mkdir -p .claude/skills && cp -r skills/local-check .claude/skills/`), open the repo in Claude Code and ask "what's missing for coffee shops in Durham?". Claude scans the reviews, shows the themes, and asks before it spends anything on the survey.

#### Or call Google's MCP straight from your agent

The same Google Maps tools are on an MCP server at `https://mapstools.googleapis.com/mcp` (send your key in the `X-Goog-Api-Key` header). Add it next to Flashpoint and your agent can do both halves itself. Keep Google's rules below in mind: the model you use must not store or train on Google Maps content.

### Ask real people

Asking costs about 1.60 USDC in Flashpoint calls. Real locals cost extra, at a price you approve first.

<!-- tagline:start (edit docs/tagline.md in flashpoint-ai/mcp-examples) -->
**[Flashpoint MCP](https://docs.flashpoint.ai):** Survey real people from any AI agent, and pay per call in USDC.

```bash
claude mcp add --transport http flashpoint https://api.flashpoint.ai/mcp
```
<!-- tagline:end -->

### Deploy in one click

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fflashpoint-ai%2Flocal-check&project-name=local-check&repository-name=local-check)

1. Click **Deploy with Vercel**.
2. Pick a name and click **Deploy**. You don't need to set any variables.
3. Open your new URL and click **Scan reviews**.

---

## What it does

**1. Scan the reviews (Google Maps, free tier).** One `search_places` call with review insights turned on. Google returns an AI summary of what reviews say about the matching places, with each claim citing its place. The app shows the summary with Google Maps sources right under it, linked to each place.

**2. Sort the themes (free, no model).** `lib/themes.ts` checks the summary against 13 themes that matter at almost any local business: price, wait times, room to sit, working, opening hours, staff, quality, dietary options, kids and families, atmosphere, cleanliness, ordering ahead, parking. Each one lands in one of three columns:

- **Reviews praise:** probably covered already
- **Reviews complain:** known pain
- **Reviews never mention:** often the best place to look. Nobody reviews the late-night coffee shop that doesn't exist.

![Pick what to ask about](docs/screenshot-themes.png)

**3. Make your bet, then ask the locals (Flashpoint).** Pick up to 6 themes (Local Check suggests the complaints and the quiet ones) and bet on the biggest gap. One short survey asks people nearby, for each theme, how much it matters and how well nearby places do. Plus one open question before any themes: what do you wish a place near you had that none of them do?

**4. The gaps.** For each theme: % who say it matters a lot, % who say nearby places deliver, and the gap. The app sets the label (big gap at 20+ points, some gap at 10+), not the survey agent, so the label always matches the numbers. Themes the reviews never mentioned that turn out to be big gaps are called out as **hidden in the reviews**.

**5. The brief.** One Markdown page: the biggest gap, the table, unprompted needs with quotes, next steps and caveats. Download or copy it.

## How each step works

| Step | What happens | Runs on | Live cost |
| --- | --- | --- | --- |
| 1. Scan | One `search_places` call with review insights, up to 10 places | Google Maps agent tools | Free for 5,000 a month, then $14 per 1,000 |
| 2. Themes | Summary sorted into praised, complained about, never mentioned | This repo, no model | Free |
| 3. Draft the survey | Two questions per theme, one open question, one switching question. Draft only. | Flashpoint `tool_survey` | 0.50 USDC |
| 4. Early read | AI personas who live or work near the area take the survey in minutes | Flashpoint `panel` | up to 0.60 USDC |
| 5. Gaps | Importance and delivery per theme, coded open answers, next steps | Flashpoint `tool_survey` | 0.50 USDC |
| 6. Ask real locals | Quote to field the same survey with real people nearby. Quote only. | Flashpoint `tool_survey` | 0.50 USDC |

About **1.60 USDC** in Flashpoint calls to ask the locals, before any real-panel spend. Prices are the public per-call prices for wallet agents in [llms.txt](https://flashpoint.ai/llms.txt). Google Maps pricing: [agent tools billing](https://developers.google.com/maps/ai/maps-experience-agent-tools).

Every prompt the app sends is shown under **For developers** at the bottom of the page, so you can copy them into your own agent.

## Google Maps rules this app follows

Google's terms for agent tools content are strict. Local Check is built around them:

- **Sources sit right after the summary,** with a link to each place on Google Maps.
- **No model reads the Google Maps text.** Themes come from keyword rules, not an LLM.
- **Nothing from Google goes to Flashpoint.** The survey gets the kind of place, the area and theme labels like "opening hours". No review text, no place names.
- **The summary isn't kept.** The downloadable brief has theme labels, counts and place links only. The CLI and `/api/scan` return the same.

If you change the app, read the [terms and attribution rules](https://developers.google.com/maps/ai/maps-experience-agent-tools) first.

## Environment variables

None are needed for demo mode. See `.env.example` for the full list. The two parts go live separately.

| Variable | What it does |
| --- | --- |
| `MAPS_MODE` | Leave it empty on your computer: a pasted key is enough. `live` turns Maps on for a Vercel deployment. `mock` keeps the demo even with a key. |
| `GOOGLE_MAPS_API_KEY` | A Google Cloud key with the Maps Experience agent tools (`mapstools.googleapis.com`) enabled. |
| `MAPS_PAGE_SIZE` | Places per scan, 1 to 10. Default 10. |
| `MAPS_EXTENDED` | `true` (default) for summaries that draw on review insights (Pro SKU). `false` for shorter ones (Essentials SKU, 10,000 free a month). |
| `FLASHPOINT_MODE` | `mock` (default) or `live` for real Flashpoint surveys |
| `WALLET_PRIVATE_KEY` | Flashpoint live mode only. A test wallet with a little USDC on Base. |
| `MAX_USDC_PER_CALL`, `MAX_USDC_PER_SESSION` | Spend caps for Flashpoint live mode. Defaults 1 and 5. |

## Go live on Vercel

1. **Reviews:** in Google Cloud, enable the Maps Experience agent tools and create an API key. Restrict it to that API. Add `MAPS_MODE` = `live` and `GOOGLE_MAPS_API_KEY` (mark it sensitive) in Vercel under **Settings > Environment Variables**. Redeploy. Any area now scans for real, free up to the monthly limit.
2. **Locals:** create a fresh wallet just for this app with a small amount of USDC on Base. Add `FLASHPOINT_MODE` = `live`, `WALLET_PRIVATE_KEY` (sensitive) and the two spend caps. Redeploy.

The app signs in to Flashpoint with the wallet and pays per call with [x402](https://docs.flashpoint.ai/authentication). It stops when a cap is reached. It never confirms a quote or recruits real people for you: that needs your go-ahead inside Flashpoint.

**Protect a live deployment.** Anyone who can open the URL can use your Google quota and spend from your wallet up to your caps. Turn on Vercel's Deployment Protection, or keep live mode on your own computer.

## Make it yours

- **Your own themes:** add entries to `THEMES` in `lib/themes.ts` (an id, a label, the question wording and the words to look for). A salon might add "booking online"; a gym might add "equipment".
- **Stricter gaps:** change the thresholds in `decideGap` in `lib/verdict.ts`.
- **Who to ask:** change `audienceFor` in `lib/types.ts`, or type an audience under **Who to ask**.
- **Your look:** CSS variables are at the top of `app/globals.css`.

## Project layout

```
app/
  page.tsx               place and area, reviews, themes, locals, brief
  parts.tsx              review summary with sources, theme picker, gap board
  api/check/[step]/      runs one step (scan, themes, design, synthetic, results, real)
  api/scan/              the free theme board as JSON
lib/
  maps.ts                Google Maps search_places client (or demo answers)
  themes.ts              the 13 themes and the keyword rules
  flashpoint.ts          MCP client: mock mode, or live with wallet sign-in + x402 and spend caps
  check.ts               the flow and the Flashpoint prompts
  verdict.ts             gap shapes and the big / some / covered rule
  brief.ts               the one-page brief
  mock*.ts               the demo neighborhood and survey answers (all made up)
scripts/
  self-test.ts           runs the full flow in demo mode (npm test)
  scan.ts                the flow as a JSON command (npm run scan)
skills/local-check/SKILL.md            the Claude Code skill (copy into .claude/skills/)
```

## Known gaps

- Keyword rules are simple. They can miss a theme phrased in an unusual way or misread the tone of a long sentence. Check the summary yourself; the columns are a starting point.
- Google's summary covers up to 10 places per scan. In a dense city, use a smaller area ("coffee shops in Old Fourth Ward, Atlanta").
- Google's response fields for agent tools are new. `parseSearch` in `lib/maps.ts` reads the documented ones and falls back gracefully; open an issue if a field changes.
- A single neighborhood is a small area for a real panel. The real-people quote may suggest widening to nearby postal codes.
- Synthetic respondents are an early read, not proof. Confirm what matters with real people nearby (step 6).

Issues and pull requests are welcome.

## License

MIT. See [LICENSE](LICENSE).
