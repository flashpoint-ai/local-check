// The one-page local opportunity brief, as Markdown. Works before the survey
// (free version: just the review themes) and after it.
//
// It never copies Google's summary text. Google's terms don't allow keeping Maps
// content, so the brief keeps theme labels, counts and links back to each place.

import type { MapsScan, ThemeBoard } from "./types";
import type { LocalVerdict } from "./verdict";

const TONE: Record<string, string> = { praised: "praised", mixed: "mixed", complained: "complaints", quiet: "not mentioned" };
const GAP: Record<string, string> = { big: "Big gap", some: "Some gap", covered: "Covered" };

export function buildBrief(scan: MapsScan, board: ThemeBoard, v?: LocalVerdict): string {
  const demo = scan.source === "demo";
  const lines: string[] = [
    `# Local Check: ${scan.business} in ${scan.area}`,
    ``,
    demo ? `_Demo. Harbor Flats and every place in it are made up._` : `_Built ${scan.scanned_at.slice(0, 10)}._`,
    ``,
  ];

  if (v) {
    const top = v.themes[0];
    lines.push(
      `## The short version`,
      ``,
      top && top.label_gap !== "covered"
        ? `The biggest gap is **${top.label.toLowerCase()}**: ${top.importance}% say it matters a lot, ${top.satisfied}% say places nearby deliver.${v.wouldSwitch !== undefined ? ` ${v.wouldSwitch}% would switch to a place that fixed what matters most to them.` : ""}`
        : `Locals say the places nearby already cover what matters to them.`,
      ``,
      `## What locals say is missing`,
      ``,
      `${v.n} ${v.source} respondents. ${v.audience}.`,
      ``,
      `| Theme | Matters a lot | Places nearby deliver | Gap | Reviews said |`,
      `|---|---|---|---|---|`,
      ...v.themes.map((t) => `| ${t.label} | ${t.importance}% | ${t.satisfied}% | ${GAP[t.label_gap]} (${t.gap > 0 ? "+" : ""}${t.gap}) | ${TONE[t.reviewTone]} |`),
      ``,
    );
    if (v.missing.length) {
      lines.push(`**In their own words** (unprompted):`, ``, ...v.missing.map((m) => `- ${m.need} (${m.share}%)${m.quote ? `: "${m.quote}"` : ""}`), ``);
    }
    if (v.nextSteps.length) lines.push(`## Next steps`, ``, ...v.nextSteps.map((s) => `- ${s}`), ``);
  } else {
    lines.push(`## Not checked yet`, ``, `This is the free version: what reviews talk about. Run the survey to find out what locals say is missing.`, ``);
  }

  lines.push(
    `## What the reviews talk about`,
    ``,
    `From Google Maps review insights for "${scan.query}" (${scan.places.length} places).`,
    ``,
    ...board.covered.map((t) => `- **${t.label}**: ${TONE[t.tone]} (${t.mentions} mention${t.mentions === 1 ? "" : "s"})`),
    ``,
    `**Never mentioned:** ${board.quiet.map((t) => t.label.toLowerCase()).join(", ") || "none"}.`,
    ``,
    // Live briefs keep only links (place IDs may be kept; names and summaries may not).
    `Places: ${scan.places.map((p, i) => { const label = demo ? p.name : `Place ${i + 1}`; return p.placeUrl ? `[${label}](${p.placeUrl})` : label; }).join(", ")}. Source: ${demo ? "demo data" : "Google Maps"}.`,
    ``,
  );

  if (v?.caveats.length) lines.push(`## Read with care`, ``, ...v.caveats.map((c) => `- ${c}`), ``);
  lines.push(`---`, `Made with [Local Check](https://github.com/flashpoint-ai/local-check): Google Maps for the reviews, the [Flashpoint MCP](https://docs.flashpoint.ai) for the people.`);
  return lines.join("\n");
}
