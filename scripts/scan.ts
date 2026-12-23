// Run Local Check from the terminal, for your own agent, a Claude skill or a cron job.
//
//   npm run scan -- "coffee shops" "Durham, NC"            # free: review themes, prints JSON, writes the brief
//   npm run scan -- "coffee shops" "Durham, NC" --field    # also asks locals (paid, Flashpoint live mode)
//   npm run scan -- "gyms" "Austin, TX" --themes hours,price,seating --audience "Adults in central Austin who work out weekly"
//
// Keys and settings come from .env.local or your shell. Your shell wins if both set the same one.
// It never asks for a real-panel quote. Google's summary text is not saved.

import { mkdirSync, writeFileSync } from "node:fs";
import { runStep, pickedThemes, type CheckInput, type Step } from "../lib/check";
import { buildBrief } from "../lib/brief";
import { DEMO } from "../lib/mock-maps";
import type { LocalVerdict } from "../lib/verdict";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* no .env.local; use the shell */
}

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const positional = args.filter((a, i) => !a.startsWith("--") && !["--themes", "--audience"].includes(args[i - 1]));
const input: CheckInput = {
  business: positional[0] ?? DEMO.business,
  area: positional[1] ?? DEMO.area,
  audience: opt("audience"),
  picked: opt("themes")?.split(",").map((s) => s.trim()).filter(Boolean),
};
const steps: Step[] = flag("field") ? ["scan", "themes", "design", "synthetic", "results"] : ["scan", "themes"];
let spent = 0;
let verdict: LocalVerdict | undefined;
const record: { step: Step; mode: string; usdc: number; text: string }[] = [];

for (const step of steps) {
  process.stderr.write(`${step}... `);
  const r = await runStep(step, input);
  if (r.scan) input.scan = r.scan;
  if (r.board) input.board = r.board;
  input.conversationId = r.conversationId;
  input.surveyId = r.surveyId;
  if (r.verdict) verdict = r.verdict;
  spent += r.costUsdc;
  // Keep Google Maps text out of the run log.
  record.push({ step, mode: r.mode, usdc: r.costUsdc, text: r.text });
  process.stderr.write(`done (${r.mode}${r.costUsdc ? `, ${r.costUsdc.toFixed(2)} USDC` : ""})\n`);
  if (r.handoff) {
    process.stderr.write(`\nFlashpoint isn't connected, so no answers were made up. Paste this into an agent with the Flashpoint MCP to ask real people:\n\n${r.handoff}\n`);
    break;
  }
  if (step === "synthetic" && r.mode === "live" && /\b(error|needs|missing|invalid)\b/i.test(r.text)) {
    process.stderr.write(`\nThe synthetic panel did not run, so results were skipped. Flashpoint said:\n${r.text}\n`);
    break;
  }
}

const scan = input.scan!;
const board = input.board!;
const dir = "runs";
mkdirSync(dir, { recursive: true });
const stamp = `${`${input.business}-${input.area}`.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const out = {
  business: input.business,
  area: input.area,
  source: scan.source,
  places: scan.places.map(({ ref, id, placeUrl }) => ({ ref, id, placeUrl })),
  themes: board,
  tested: pickedThemes(input).map((t) => t.id),
  verdict: verdict ?? null,
  flashpoint_usdc: spent,
};
writeFileSync(`${dir}/${stamp}.json`, JSON.stringify({ ...out, steps: record }, null, 2));
writeFileSync(`${dir}/${stamp}-brief.md`, buildBrief(scan, board, verdict));
console.log(JSON.stringify(out, null, 2));
process.stderr.write(`\nSaved runs/${stamp}-brief.md and runs/${stamp}.json. Flashpoint spend: ${spent.toFixed(2)} USDC.\n`);
