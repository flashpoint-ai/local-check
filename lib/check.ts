// The Local Check flow. Free steps first, paid steps after.
//
//   scan       -> Google Maps search_places with review insights: an AI summary of
//                 what reviews say about this kind of place in the area. Free tier.
//   themes     -> Local Check sorts that summary into themes: praised, complained
//                 about, or never mentioned. Plain rules, no model, no key.
//   design     -> Flashpoint tool_survey drafts one survey for locals (draft only)
//   synthetic  -> Flashpoint panel runs AI personas who match the locals. Minutes.
//   results    -> Flashpoint tool_survey scores each theme as JSON
//   real       -> Flashpoint tool_survey QUOTE to ask real locals. Quote only.
//
// Only theme labels, the kind of place and the area go to Flashpoint. Google Maps
// text never leaves the scan step.
//
// Flashpoint live cost (public wallet prices): 0.50 + up to 0.60 + 0.50 = about
// 1.60 USDC, plus 0.50 for the real-panel quote.

import { getClient, getMode, type ToolResult } from "./flashpoint";
import { handoffPrompt } from "./handoff";
import { scanArea, getMapsMode } from "./maps";
import { buildThemes, themeById } from "./themes";
import { extractVerdict, VERDICT_SCHEMA, type LocalVerdict } from "./verdict";
import { stripJson } from "./reply";
import { audienceFor, type MapsScan, type ThemeBoard, type ThemeHit } from "./types";

export type Step = "scan" | "themes" | "design" | "synthetic" | "results" | "real";
export const STEPS: Step[] = ["scan", "themes", "design", "synthetic", "results", "real"];

export type CheckInput = {
  business: string;
  area: string;
  /** Who to survey. Defaults to adults near the area who used this kind of place lately. */
  audience?: string;
  /** Theme ids to test. Defaults to the ones Local Check suggests. */
  picked?: string[];
  syntheticSize?: number;
  realSize?: number;
  scan?: MapsScan;
  board?: ThemeBoard;
  conversationId?: string;
  surveyId?: string;
};

export type StepResult = Omit<ToolResult, "data"> & {
  step: Step;
  tool: string;
  brief: string;
  mode: "mock" | "live";
  scan?: MapsScan;
  board?: ThemeBoard;
  verdict?: LocalVerdict;
  /** Set instead of made-up answers when the research is real and Flashpoint isn't connected. */
  handoff?: string;
};

export const TOOL_FOR: Record<Step, string> = {
  scan: "google-maps search_places",
  themes: "local rules (no model)",
  design: "tool_survey",
  synthetic: "panel",
  results: "tool_survey",
  real: "tool_survey",
};

export const audienceOf = (i: CheckInput) => i.audience?.trim() || audienceFor(i.business, i.area);

/** The themes to test, in the order chosen. At most 6 keeps the survey short. */
export function pickedThemes(i: CheckInput): ThemeHit[] {
  const ids = (i.picked?.length ? i.picked : i.board?.suggested ?? []).slice(0, 6);
  return ids
    .map((id) => {
      const t = themeById(id, i.board);
      if (!t) return undefined;
      return "tone" in t ? t : { id: t.id, label: t.label, ask: t.ask, tone: "quiet" as const, mentions: 0, good: 0, bad: 0, refs: [] };
    })
    .filter((t): t is ThemeHit => !!t);
}

export function buildPrompt(step: Exclude<Step, "scan" | "themes">, input: CheckInput): string {
  const themes = pickedThemes(input);
  const list = themes.map((t) => `- ${t.id}: ${t.ask}`).join("\n");
  const audience = audienceOf(input);
  const place = input.business.trim();
  switch (step) {
    case "design":
      return [
        `We want to find out what is missing for ${place} in ${input.area}: what people nearby want that the places there don't give them.`,
        `Audience: ${audience}`,
        `Themes to test:`,
        list,
        ``,
        `Design one survey of at most 14 questions. Keep it a DRAFT. Do not publish, recruit or send anything.`,
        `- Screen for the audience above, and ask which ${place} nearby they use and how often.`,
        `- For each theme, two 5-point questions: how important it is to them, and how well the ${place} near them do on it. Randomize theme order.`,
        `- One open-ended question first, before the themes: "What do you wish a ${place.replace(/s$/, "")} near you had that none of them do?"`,
        `- One question: would they switch to a new place that fixed the thing that matters most to them?`,
        `- End with 2 or 3 profile questions we can split results by. Never name a business.`,
        `Run surveycheck and publish readiness. Reply with the question list and the survey_id.`,
      ].join("\n");
    case "synthetic":
      return [
        `Create a synthetic panel of ${Math.min(200, input.syntheticSize ?? 150)} personas matching: ${audience}.`,
        `Run them through survey ${input.surveyId ?? "(the draft from this conversation)"}. Tag responses as synthetic. Do not recruit real people.`,
      ].join("\n");
    case "results":
      return [
        `Analyze the responses so far (synthetic, plus real if any were fielded, reported separately).`,
        `Themes:`,
        list,
        `For each theme give importance: the % who rated it 4 or 5 for importance, and satisfied: the % who rated the places near them 4 or 5 on it (both 0 to 100). Add the key numbers in words and one short quote.`,
        `Code the open-ended answers into the top 3 to 5 unmet needs with the % who raised each. Give wouldSwitch: the % who would switch. Add 2 to 4 next steps for someone opening or running a ${input.business.trim().replace(/s$/, "")} there, and anything synthetic results or small groups can't tell us.`,
        "End with one ```json code block in exactly this shape. Use plain numbers (no % signs) and no links or receipts inside the JSON:",
        VERDICT_SCHEMA,
      ].join("\n");
    case "real":
      return [
        `Before we act on this, we want to confirm it with real people nearby.`,
        `Audience: ${input.realSize ?? 300} real respondents matching: ${audience}.`,
        `Get a price QUOTE ONLY to recruit them (Prolific or Dynata, whichever fits) for this same survey, with feasibility and field time for this area.`,
        `Do NOT confirm, check out or charge anything.`,
      ].join("\n");
  }
}

export async function runStep(step: Step, input: CheckInput): Promise<StepResult> {
  if (!input.business?.trim() || !input.area?.trim()) throw new Error("Enter a kind of place and an area first.");
  if (step !== "scan" && !input.scan) throw new Error("Scan the reviews first.");
  if (["design", "synthetic", "results", "real"].includes(step) && !input.board) throw new Error("Sort the themes first.");
  if (["design", "synthetic", "results", "real"].includes(step) && !pickedThemes(input).length) throw new Error("Pick at least one theme to test.");
  if (["synthetic", "results", "real"].includes(step) && !input.conversationId) throw new Error("Draft the survey first.");

  if (step === "scan") {
    const scan = await scanArea(input.business, input.area);
    return {
      text: `${scan.places.length} places, summary of ${scan.summary.split(/\s+/).length} words.`,
      costUsdc: 0,
      step,
      tool: TOOL_FOR.scan,
      brief: `POST mapstools.googleapis.com/v1:searchText {"textQuery": "${scan.query}", "includeExtendedDetails": true}`,
      mode: scan.source === "demo" ? "mock" : "live",
      scan,
    };
  }
  if (step === "themes") {
    const board = buildThemes(input.scan!);
    return {
      text: `${board.covered.length} themes in the reviews, ${board.quiet.length} never mentioned.`,
      costUsdc: 0,
      step,
      tool: TOOL_FOR.themes,
      brief: "Keyword rules in lib/themes.ts",
      mode: "mock",
      board,
    };
  }

  if (input.scan!.source !== "demo" && getMode() === "mock") {
    const prompt = buildPrompt("design", input);
    return { text: "Survey prompt ready. Nothing was sent.", costUsdc: 0, step, tool: TOOL_FOR[step], brief: prompt, mode: "mock", handoff: handoffPrompt(prompt) };
  }

  const client = await getClient();
  const tool = TOOL_FOR[step];
  const prompt = buildPrompt(step, input);
  const args: Record<string, unknown> =
    tool === "panel"
      ? {
          action: "synth_create_and_run",
          name: `Local check: ${input.business} in ${input.area}`.slice(0, 80),
          num_respondents: Math.min(200, input.syntheticSize ?? 150),
          research_objective: prompt,
          survey_id: input.surveyId,
        }
      : {
          brief: prompt,
          ...(input.conversationId ? { conversation_id: input.conversationId } : {}),
          ...(input.surveyId ? { survey_id: input.surveyId } : {}),
        };

  const res = await client.callTool(tool, args);
  const surveyId = (tool === "tool_survey" && res.surveyId) || input.surveyId;
  const verdict =
    step === "results"
      ? extractVerdict(res.text, { business: input.business, area: input.area, audience: audienceOf(input), surveyId, plan: pickedThemes(input) })
      : undefined;

  return {
    text: verdict ? stripJson(res.text) : res.text,
    costUsdc: res.costUsdc,
    conversationId: tool === "tool_survey" ? (res.conversationId ?? input.conversationId) : input.conversationId,
    surveyId,
    step,
    tool,
    brief: prompt,
    mode: client.mode,
    verdict,
  };
}

export { getMapsMode };
