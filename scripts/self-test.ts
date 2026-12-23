// Runs the whole flow in demo mode and checks every step. No network, no spend.
//   npm test
process.env.MAPS_MODE = "mock";
process.env.FLASHPOINT_MODE = "mock";
process.env.MOCK_DELAY_MS = "0";

import { runStep, STEPS, buildPrompt, pickedThemes, type CheckInput } from "../lib/check";
import { extractVerdict, decideGap, type LocalVerdict } from "../lib/verdict";
import { buildThemes, sentences, citedRefs } from "../lib/themes";
import { getMapsMode, parseSearch } from "../lib/maps";
import { buildBrief } from "../lib/brief";
import { DEMO, DEMO_SCAN } from "../lib/mock-maps";
import { checkPanelArgs } from "../lib/mock";

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) failures++;
};

const input: CheckInput = { business: DEMO.business, area: DEMO.area, syntheticSize: 150 };
let verdict: LocalVerdict | undefined;
for (const step of STEPS) {
  const r = await runStep(step, input);
  check(r.mode === "mock" && r.costUsdc === 0, `${step}: demo, no spend (${r.tool})`);
  if (r.scan) input.scan = r.scan;
  if (r.board) input.board = r.board;
  input.conversationId = r.conversationId;
  input.surveyId = r.surveyId;
  if (r.verdict) verdict = r.verdict;
}

// Scan and themes
const s = input.scan!;
check(s.places.length === 5 && s.summary.includes("[4]"), "demo scan has 5 places and a cited summary");
check(sentences(s.summary).length === 8, `summary splits into 8 sentences (got ${sentences(s.summary).length})`);
check(citedRefs("a [0], [1] b [1]").join(",") === "0,1", "citations are read and de-duplicated");
const b = input.board!;
const tone = (id: string) => [...b.covered, ...b.quiet].find((t) => t.id === id)?.tone;
check(tone("quality") === "praised" && tone("staff") === "praised", "quality and staff read as praised");
check(tone("seating") === "complained" && tone("wait") === "complained", `seating and wait read as complaints (${tone("seating")}, ${tone("wait")})`);
check(tone("price") === "mixed" || tone("price") === "complained", `price reads as mixed or complaints (${tone("price")})`);
check(tone("hours") === "quiet" && tone("options") === "quiet" && tone("family") === "quiet", "hours, dietary options and families are never mentioned");
check(b.suggested.length === 6 && !b.suggested.includes("quality") && b.suggested.includes("hours"), `suggested themes skip praised ones: ${b.suggested.join(", ")}`);
check([...b.covered].find((t) => t.id === "seating")!.refs.includes(1), "themes keep the places they came from");

// A long, busy summary: a never-mentioned theme still makes the list
const busy = buildThemes({
  ...DEMO_SCAN,
  summary: [
    "Staff are friendly and the service is great, but one spot has rude staff at times [0].",
    "The atmosphere is cozy, though it can get loud [1].",
    "Seating is plentiful and comfortable, but it can fill up on weekends [2].",
    "Good wifi makes it a favorite for laptops, but outlets are limited [3].",
    "Oat milk and vegan pastries are popular, though the gluten-free selection is limited [4].",
    "Easy parking, but street spots are hard to find downtown [0].",
    "Mobile order pickup is quick [1].",
    "It closes early on Sundays [2].",
    "The espresso is packed with flavor [3].",
  ].join(" "),
});
check(busy.suggested[0] === "hours" && busy.suggested.includes("price"), `complaints first, then never-mentioned themes: ${busy.suggested.join(", ")}`);
check([...busy.covered].find((t) => t.id === "quality")?.tone === "praised", '"packed with flavor" reads as praise');

// Google Maps content stays out of Flashpoint
const design = buildPrompt("design", input);
const leaked = sentences(s.summary).some((x) => design.includes(x.slice(0, 30))) || s.places.some((p) => design.includes(p.name));
check(!leaked, "no Google Maps text or place names reach the Flashpoint prompts");
check(/DRAFT/.test(design) && /Never name a business/.test(design), "survey stays a draft and names no business");
check(/QUOTE ONLY/.test(buildPrompt("real", input)) && /Do NOT confirm/.test(buildPrompt("real", input)), "real-people step is quote only");

// Results
const v = verdict;
check(!!v && v.themes.length === pickedThemes(input).length, "results scored every picked theme");
check(!!v && v.themes[0].id === "hours" && v.themes[0].label_gap === "big", `biggest gap is opening hours (${v?.themes[0]?.id})`);
check(!!v && v.themes.every((t, i, a) => i === 0 || a[i - 1].gap >= t.gap), "themes are sorted by gap");
check(!!v && v.missing.length > 0 && v.wouldSwitch === 46, "open-ended needs and switch share come through");
check(!!v && v.themes.some((t) => t.reviewTone === "quiet" && t.label_gap === "big"), "at least one big gap was invisible in the reviews");

// The label comes from the numbers, not from the agent.
check(decideGap(60, 40) === "big" && decideGap(50, 40) === "some" && decideGap(50, 45) === "covered", "gap thresholds");
const sneaky = "```json\n" + JSON.stringify({ themes: [{ id: "hours", importance: 50, satisfied: 48, label_gap: "big" }] }) + "\n```";
check(extractVerdict(sneaky, { business: "x", area: "y", audience: "z", plan: pickedThemes(input) })!.themes[0].label_gap === "covered", "agent can't override the gap label");
const pct = '```json\n{"themes":[{"id":"hours","importance":"70%","satisfied":20}]}\n```';
check(extractVerdict(pct, { business: "x", area: "y", audience: "z", plan: pickedThemes(input) })?.themes[0].importance === 70, "percent signs in the JSON are tolerated");
check(extractVerdict("no json here", { business: "x", area: "y", audience: "z", plan: pickedThemes(input) }) === undefined, "no JSON means no verdict, not a made-up one");

// Picking your own themes
const mine = await runStep("design", { ...input, picked: ["price", "parking"], conversationId: undefined, surveyId: undefined });
check(/- price: /.test(mine.brief) && /- parking: /.test(mine.brief) && !/- hours: /.test(mine.brief), "picked themes replace the suggested ones");
let threw = false;
try {
  await runStep("design", { ...input, picked: ["nope"] });
} catch {
  threw = true;
}
check(threw, "unknown themes are refused before any call");

// Parsing a live reply
const live = parseSearch(
  {
    summary: "Two shops [0], [1].",
    places: [
      { place: "places/abc", id: "abc", displayName: { text: "Real Shop" }, googleMapsLinks: { placeUrl: "https://maps.google.com/?cid=1", reviewsUrl: "https://maps.google.com/?cid=1&r" }, attribution: { provider: "Google Maps" } },
      { place: "places/def", id: "def" },
    ],
  },
  { business: "coffee shops", area: "Somewhere", query: "coffee shops in Somewhere" },
);
check(live.places[0].name === "Real Shop" && !!live.places[0].placeUrl?.includes("cid=1") && live.places[1].name === "Place 2", "live search reply parses, with fallbacks");

// Brief
const brief = buildBrief(s, b, v);
check(/What locals say is missing/.test(brief) && /\| Opening hours \| 68%/.test(brief) && /Demo/.test(brief), "brief has the gap table");
check(!sentences(s.summary).some((x) => brief.includes(x.slice(0, 30))), "brief never copies Google's summary");
check(/Not checked yet/.test(buildBrief(s, b)), "brief works before the survey (free version)");
const liveBrief = buildBrief({ ...live, places: live.places }, buildThemes(live));
check(!liveBrief.includes("Real Shop") && liveBrief.includes("Place 1"), "live briefs keep links, not place names");

check(DEMO_SCAN.places.every((p) => p.attribution === "Demo data"), "demo places are labeled as demo data");


// Panel actions were renamed (create_and_run -> synth_create_and_run, Dec 2026).
let oldNameRejected = false;
try { checkPanelArgs({ action: "create_and_run", name: "x", num_respondents: 10, research_objective: "x" }); } catch { oldNameRejected = true; }
check(oldNameRejected, "panel rejects the old create_and_run action name");
let newNameOk = true;
try { checkPanelArgs({ action: "synth_create_and_run", name: "x", num_respondents: 10, research_objective: "x", survey_id: "s" }); } catch { newNameOk = false; }
check(newNameOk, "panel accepts synth_create_and_run");

// A pasted key turns the live step on locally, but not on a public Vercel URL.
const saved = { ...process.env };
const mode = (e: Record<string, string>) => {
  for (const k of ["MAPS_MODE", "GOOGLE_MAPS_API_KEY", "VERCEL"]) delete process.env[k];
  Object.assign(process.env, e);
  return getMapsMode();
};
check(mode({}) === "mock", "no key: demo");
check(mode({ GOOGLE_MAPS_API_KEY: "k" }) === "live", "a pasted key is enough on your computer");
check(mode({ GOOGLE_MAPS_API_KEY: "k", VERCEL: "1" }) === "mock", "on Vercel a key alone stays in demo");
check(mode({ GOOGLE_MAPS_API_KEY: "k", VERCEL: "1", MAPS_MODE: "live" }) === "live", "on Vercel MAPS_MODE=live opts in");
check(mode({ GOOGLE_MAPS_API_KEY: "k", MAPS_MODE: "mock" }) === "mock", "MAPS_MODE=mock keeps the demo");
for (const k of ["MAPS_MODE", "GOOGLE_MAPS_API_KEY", "VERCEL"]) delete process.env[k];
Object.assign(process.env, saved);

// Real research and no Flashpoint wallet: hand back the survey prompt, never made-up answers.
for (const step of ["design", "synthetic", "results", "real"] as const) {
  const h = await runStep(step, { ...input, scan: { ...input.scan!, source: "google-maps" as never } });
  check(!!h.handoff && !h.verdict && h.costUsdc === 0, `${step}: survey prompt instead of made-up answers`);
}

console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exit(failures ? 1 : 0);
