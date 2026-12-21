// Canned answers shaped like Flashpoint's agent replies, used when
// FLASHPOINT_MODE=mock. No wallet, no network, no spend. Every number is made up.

type MockResult = { text: string; data?: Record<string, unknown>; conversationId?: string; surveyId?: string };

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fakeId = (prefix: string) => `${prefix}_demo_${Math.random().toString(36).slice(2, 10)}`;

/** Made-up scores for the demo neighborhood: [importance, satisfied, stat, quote]. */
const SCORES: Record<string, [number, number, string, string]> = {
  hours: [68, 19, "68% say hours matter a lot; only 19% say places nearby are open when they need them. Most shops close by 3 PM.", "After work there's nowhere to sit with a coffee that isn't a bar."],
  seating: [61, 28, "61% want room to sit and stay; 28% say they can usually find a seat.", "I end up taking it to go because there's never a table."],
  options: [44, 27, "44% care about dietary options; 27% say nearby menus cover them.", "One oat milk and no food I can eat."],
  wait: [57, 41, "57% care about short waits; 41% are happy with waits nearby. Weekends are the problem.", "Saturday mornings the line at the ferry spot is out the door."],
  price: [63, 52, "63% care about fair prices; 52% say nearby prices feel fair.", "It's gone up, but it's still better than the chains."],
  family: [31, 18, "31% care about room for kids or a stroller; 18% are happy with what's nearby.", "No high chairs anywhere and the doors are tough with a stroller."],
  parking: [36, 30, "36% care about parking or access; 30% are fine with it.", "I walk, so it's fine for me."],
  work: [39, 33, "39% want a place to work; 33% say one place nearby works for that.", "Mill Yard-style places are full by 9."],
  vibe: [47, 38, "47% care about atmosphere; 38% are happy with it.", "Lunch hour is too loud to talk."],
  clean: [52, 49, "52% care about clean spaces; 49% are happy.", "No complaints."],
  ordering: [42, 21, "42% want to order ahead; 21% say they can.", "Let me order on the ferry and grab it."],
  staff: [58, 81, "58% care about friendly staff; 81% say staff nearby are great.", "They know my order before I say it."],
  quality: [74, 79, "74% care about quality; 79% say it's great already.", "The coffee here is better than downtown."],
};

const themeIds = (brief: string) => [...brief.matchAll(/^- ([a-z0-9_-]+): /gm)].map((m) => m[1]);

// Current panel actions (flashpoint.ai/llms.txt, Dec 2026). The old names
// create, run and create_and_run were renamed, so demo mode rejects them too.
export const PANEL_ACTIONS = ["synth_create", "synth_run", "synth_create_and_run", "recruit"];

export function checkPanelArgs(args: Record<string, unknown>) {
  const action = String(args.action ?? "");
  if (!PANEL_ACTIONS.includes(action)) {
    throw new Error(`panel: unknown action "${action}". Use one of ${PANEL_ACTIONS.join(", ")}.`);
  }
  if (action.startsWith("synth_create")) {
    for (const key of ["name", "num_respondents", "research_objective"]) {
      if (args[key] === undefined || args[key] === "") throw new Error(`panel ${action}: missing ${key}`);
    }
  }
}

export async function mockCallTool(name: string, args: Record<string, unknown>): Promise<MockResult> {
  if (name === "panel") checkPanelArgs(args);
  await delay(Number(process.env.MOCK_DELAY_MS ?? 900));
  const brief = String(args.brief ?? args.research_objective ?? "");

  if (name === "panel") {
    const size = Number(args.num_respondents ?? 150);
    return {
      text: `Synthetic panel created (panel_id: syn_demo_01): ${size} personas who live or work near the area and visited a coffee shop in the last month. Fit score vs target population: 0.79.\nRan ${size} personas through survey ${String(args.survey_id ?? "srv_demo")}. ${size} completes, tagged source=synthetic. No real people were contacted.`,
    };
  }
  if (name !== "tool_survey") return { text: `(mock) ${name} called.` };

  const conversationId = (args.conversation_id as string) || fakeId("conv");
  const surveyId = (args.survey_id as string) || fakeId("srv");
  if (brief.startsWith("We want to find out what is missing")) return { conversationId, surveyId, text: design(themeIds(brief)) };
  if (brief.startsWith("Analyze the responses")) return { conversationId, surveyId, text: results(themeIds(brief)) };
  if (brief.startsWith("Before we act on this")) return { conversationId, surveyId, text: REAL };
  return { conversationId, surveyId, text: "(mock) Done." };
}

function design(ids: string[]): string {
  const lines = [
    `Draft ready: "Coffee near you" (${Math.min(14, 6 + ids.length * 2)} questions, about 4 minutes). Nothing has been sent. The survey never names a business.`,
    ``,
    `1. Screener: live or work in or near the area, visited a coffee shop nearby in the last month`,
    `2. Which coffee shops nearby do you go to, and how often?`,
    `3. Open end: What do you wish a coffee shop near you had that none of them do?`,
    ...ids.map((id, i) => `${4 + i}. ${id}: How important is this to you? / How well do coffee shops near you do on it? (5-point each)`),
    `${4 + ids.length}. Would you switch to a new place that fixed the thing that matters most to you?`,
    `${5 + ids.length}. Age band`,
    `${6 + ids.length}. Work from home, commute, or neither`,
    ``,
    `Theme order is randomized. surveycheck: passed. Publish readiness: ready (draft, not published).`,
    `survey_id: srv_demo_harbor`,
  ];
  return lines.join("\n");
}

function results(ids: string[]): string {
  const themes = ids.map((id) => {
    const [importance, satisfied, stat, quote] = SCORES[id] ?? [45, 35, "45% say this matters; 35% are happy with it nearby.", "It would be nice."];
    return { id, importance, satisfied, stat, quote };
  });
  const json = {
    source: "synthetic",
    n: 150,
    themes,
    missing: [
      { need: "Somewhere to sit after 5 PM that isn't a bar", share: 34, quote: "An evening coffee spot with decent lights would be packed." },
      { need: "More tables and a place to stay a while", share: 22, quote: "Somewhere I could meet a friend and actually sit." },
      { need: "Order ahead for the ferry commute", share: 15, quote: "Let me order on the ferry and grab it." },
      { need: "Real food, not just pastries", share: 11, quote: "A sandwich would keep me there through lunch." },
    ],
    wouldSwitch: 46,
    nextSteps: [
      "Test an evening format (open to 9 PM, low lights, decaf and non-alcoholic menu) with a short pop-up before signing a lease.",
      "Look for a space with room for 30+ seats; seating is the second-biggest gap.",
      "Offer order-ahead pickup timed to the ferry schedule.",
      "Confirm with real locals before spending: synthetic answers are an early read.",
    ],
    caveats: [
      "Synthetic personas are an early read. Confirm with real people nearby before acting.",
      "Commuters and people who work from home answered differently on hours; check both groups in the real survey.",
    ],
  };
  return [
    `Results (150 synthetic respondents who live or work near the area).`,
    ``,
    `People like the coffee and the staff here; that part is covered. What's missing is time and space: almost no one can get a coffee and a seat after mid-afternoon, and seats are hard to find at any hour.`,
    ``,
    "```json",
    JSON.stringify(json, null, 2),
    "```",
  ].join("\n");
}

const REAL = `Quote for 300 real respondents who live or work near the area, same survey:

- Panel: Prolific (location screen by postal code) with a Dynata fallback
- Feasibility: medium. A single neighborhood is a small area; estimated incidence 6% after the location screen. We may widen to nearby postal codes.
- Estimated field time: 5 to 8 days
- Estimated cost: $960 (incentives plus panel fee)

Nothing has been booked or charged. Confirm in Flashpoint to field it.`;
