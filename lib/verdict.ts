// What locals said about each theme. The survey agent returns two numbers per
// theme; the app works out the gap and the label from them, so the label can
// never disagree with the data.

import { extractJson } from "./reply";
import type { ThemeHit } from "./types";

export type GapLabel = "big" | "some" | "covered";

export type ThemeResult = {
  id: string;
  label: string;
  /** What the reviews said about it before the survey. */
  reviewTone: ThemeHit["tone"];
  /** % who rate this 4 or 5 out of 5 for importance. */
  importance: number;
  /** % who rate the places near them 4 or 5 out of 5 on it. */
  satisfied: number;
  /** importance minus satisfied, in points. */
  gap: number;
  label_gap: GapLabel;
  stat: string;
  quote?: string;
};

export type Missing = { need: string; share: number; quote?: string };

export type LocalVerdict = {
  survey_id?: string;
  updated_at: string;
  business: string;
  area: string;
  audience: string;
  source: "synthetic" | "real";
  n: number;
  /** Biggest gap first. */
  themes: ThemeResult[];
  /** Unprompted answers to "what do you wish a place near you had?" */
  missing: Missing[];
  /** % who would switch to a new place that fixed their top gap. */
  wouldSwitch?: number;
  nextSteps: string[];
  caveats: string[];
};

/** A big gap is 20+ points between how much people care and how well nearby places do. */
export function decideGap(importance: number, satisfied: number): GapLabel {
  const gap = importance - satisfied;
  if (gap >= 20) return "big";
  if (gap >= 10) return "some";
  return "covered";
}

export const VERDICT_SCHEMA = `{
  "source": "synthetic | real",
  "n": 0,
  "themes": [{
    "id": "hours",
    "importance": 0,
    "satisfied": 0,
    "stat": "the key numbers in words",
    "quote": "one short open-ended answer"
  }],
  "missing": [{ "need": "short label", "share": 0, "quote": "one short answer" }],
  "wouldSwitch": 0,
  "nextSteps": ["string"],
  "caveats": ["string"]
}`;

const num = (v: unknown, fallback = 0) => {
  const n = typeof v === "string" ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const strs = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

export function extractVerdict(
  text: string,
  ctx: { business: string; area: string; audience: string; surveyId?: string; plan: ThemeHit[] },
): LocalVerdict | undefined {
  const j = extractJson(text) as Record<string, unknown> | undefined;
  if (!j || !Array.isArray(j.themes)) return undefined;
  const byId = new Map(ctx.plan.map((t) => [t.id, t]));
  const themes = (j.themes as Record<string, unknown>[])
    .map((r, i): ThemeResult | undefined => {
      const planned = byId.get(String(r.id)) ?? ctx.plan[i];
      if (!planned) return undefined;
      const imp = num(r.importance, NaN);
      const sat = num(r.satisfied ?? r.satisfaction, NaN);
      if (!Number.isFinite(imp) || !Number.isFinite(sat)) return undefined;
      const importance = clamp(imp);
      const satisfied = clamp(sat);
      return {
        id: planned.id,
        label: planned.label,
        reviewTone: planned.tone,
        importance,
        satisfied,
        gap: importance - satisfied,
        label_gap: decideGap(importance, satisfied),
        stat: String(r.stat ?? ""),
        quote: r.quote ? String(r.quote) : undefined,
      };
    })
    .filter((t): t is ThemeResult => !!t)
    .sort((a, b) => b.gap - a.gap);
  if (!themes.length) return undefined;
  const missing = (Array.isArray(j.missing) ? (j.missing as Record<string, unknown>[]) : [])
    .map((m) => ({ need: String(m.need ?? ""), share: clamp(num(m.share)), quote: m.quote ? String(m.quote) : undefined }))
    .filter((m) => m.need);
  return {
    survey_id: ctx.surveyId,
    updated_at: new Date().toISOString(),
    business: ctx.business,
    area: ctx.area,
    audience: ctx.audience,
    source: j.source === "real" ? "real" : "synthetic",
    n: num(j.n),
    themes,
    missing,
    wouldSwitch: j.wouldSwitch === undefined ? undefined : clamp(num(j.wouldSwitch)),
    nextSteps: strs(j.nextSteps ?? j.next_steps),
    caveats: strs(j.caveats),
  };
}
