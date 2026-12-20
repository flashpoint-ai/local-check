// Turns Google's review summary into a theme board, with plain keyword rules.
// No model reads the Google Maps text, and only theme labels (never review
// text) go on to the survey. That keeps the free step inside the Google Maps
// terms, which say Maps content must not be stored by or used to train a model.

import type { MapsScan, ThemeBoard, ThemeHit, Tone } from "./types";

export type Theme = { id: string; label: string; ask: string; words: string[] };

/** Things people care about at almost any local business. Add your own in THEMES or pass extra themes in. */
export const THEMES: Theme[] = [
  { id: "price", label: "Price and value", ask: "prices that feel fair for what you get", words: ["price", "pricey", "expensive", "affordable", "cheap", "value", "deal", "overpriced", "cost", "prices", "priced", "budget", "inexpensive", "reasonable"] },
  { id: "wait", label: "Wait times", ask: "short waits, even at busy times", words: ["wait", "line", "lines", "slow", "quick", "busy", "rush", "crowded", "packed"] },
  { id: "seating", label: "Room to sit or stay", ask: "enough room to sit down and stay a while", words: ["seating", "seat", "seats", "space", "spacious", "cramped", "tables", "patio", "outdoor", "room to"] },
  { id: "work", label: "Good for working", ask: "a place you can work or study (wifi, outlets, quiet corners)", words: ["wifi", "wi-fi", "laptop", "laptops", "outlets", "study", "remote work", "work from"] },
  { id: "hours", label: "Opening hours", ask: "open early or late enough for your schedule", words: ["late", "early", "hours", "open until", "closes", "24 hours", "evening", "weekend hours"] },
  { id: "staff", label: "Staff and service", ask: "friendly, knowledgeable staff", words: ["staff", "friendly", "service", "barista", "baristas", "rude", "welcoming", "owner", "team"] },
  { id: "quality", label: "Quality", ask: "consistently high quality", words: ["quality", "fresh", "delicious", "tasty", "taste", "best", "excellent", "consistent", "inconsistent", "flavor", "flavorful"] },
  { id: "options", label: "Choices and dietary needs", ask: "options for your diet (vegan, gluten-free, dairy-free and so on)", words: ["vegan", "gluten", "dairy-free", "oat milk", "options", "variety", "selection", "menu", "plant-based"] },
  { id: "family", label: "Kids and families", ask: "a place that works with kids or a stroller", words: ["kids", "family", "families", "children", "stroller", "kid-friendly", "dog-friendly", "dogs"] },
  { id: "vibe", label: "Atmosphere and noise", ask: "the right atmosphere (noise level, music, decor)", words: ["quiet", "loud", "noisy", "music", "vibe", "atmosphere", "cozy", "decor", "ambiance"] },
  { id: "clean", label: "Cleanliness", ask: "clean spaces and restrooms", words: ["clean", "dirty", "restroom", "restrooms", "bathroom", "tidy", "spotless"] },
  { id: "ordering", label: "Ordering ahead and delivery", ask: "ordering ahead, booking online or delivery", words: ["order ahead", "app", "online", "reservation", "reservations", "book", "booking", "delivery", "mobile order", "pickup"] },
  { id: "parking", label: "Parking and getting there", ask: "easy parking or an easy walk or transit ride", words: ["parking", "park", "walkable", "transit", "bike", "drive-thru", "drive through", "accessible"] },
];

const GOOD = ["great", "good", "love", "loved", "friendly", "praise", "praised", "praises", "excellent", "best", "favorite", "fast", "quick", "cozy", "spacious", "fair", "affordable", "welcoming", "clean", "fresh", "consistent", "plenty", "easy", "delicious", "worth it", "popular", "remember"];
// Kept narrow on purpose: "long", "few" and "packed" alone are often praise ("packed with flavor").
const BAD = ["slow", "expensive", "pricey", "overpriced", "cramped", "complain", "complaints", "complained", "limited", "lack", "lacks", "lacking", "few seats", "few options", "hard to", "difficult", "crowded", "gets packed", "long line", "long lines", "long wait", "long waits", "can be long", "rude", "dirty", "noisy", "loud", "inconsistent", "wish", "tight", "fill up", "crept up", "gone up", "closes early", "close early", "not enough", "hard to find", "disappointing", "downside", "drawback", "unfortunately"];
const CONTRAST = /\b(?:but|though|although|however|yet)\b/i;

/** Whole-word match that also takes plurals and simple endings: "seat" matches "seats", "seated", "seating". */
const has = (text: string, w: string) => new RegExp(`(^|[^a-z])${w.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}(?:s|es|d|ed|ing)?([^a-z]|$)`, "i").test(text);

/** Split the summary into sentences, keeping the [n] citations with the sentence they follow. */
export function sentences(summary: string): string[] {
  return summary
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?](?:\s*\[\d+\](?:,\s*\[\d+\])*)?)\s+(?=[A-Z"])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const citedRefs = (text: string) => [...new Set([...text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))];

type Lean = 1 | -1 | 0;
const leanOf = (clause: string): Lean => (BAD.some((w) => has(clause, w)) ? -1 : GOOD.some((w) => has(clause, w)) ? 1 : 0);

/** Split a sentence at "but", "though" and so on. A clause with no words of its own leans against the clause before it. */
export function clauses(sentence: string): { text: string; lean: Lean }[] {
  const parts = sentence.split(CONTRAST).map((c) => c.trim()).filter(Boolean);
  const out: { text: string; lean: Lean }[] = [];
  parts.forEach((text, i) => {
    let lean = leanOf(text);
    if (lean === 0 && i > 0) lean = (-out[i - 1].lean) as Lean;
    out.push({ text, lean });
  });
  return out;
}

/** Tone from the share of negative clauses: over half is complaints, a fifth or more is mixed. */
function toneOf(good: number, bad: number): Tone {
  const share = good + bad ? bad / (good + bad) : 0;
  if (share > 0.5) return "complained";
  if (share >= 0.2) return "mixed";
  return "praised";
}

const badShare = (h: ThemeHit) => (h.good + h.bad ? h.bad / (h.good + h.bad) : 0);

/**
 * Which themes to test, at most 6: up to 3 complaints (most negative first), then up to 2
 * themes the reviews never mention (the gaps reviews can't show), then mixed themes by how
 * negative they are, then anything left. Praised themes are never suggested.
 */
export function suggest(covered: ThemeHit[], quiet: ThemeHit[]): string[] {
  const complained = covered.filter((h) => h.tone === "complained").sort((a, b) => b.bad - a.bad || badShare(b) - badShare(a));
  const mixed = covered.filter((h) => h.tone === "mixed").sort((a, b) => badShare(b) - badShare(a) || b.bad - a.bad);
  const order = [...complained.slice(0, 3), ...quiet.slice(0, 2), ...mixed, ...complained.slice(3), ...quiet.slice(2)];
  return order.slice(0, 6).map((h) => h.id);
}

export function buildThemes(scan: MapsScan, extra: Theme[] = []): ThemeBoard {
  const parts = sentences(scan.summary);
  const all = [...THEMES, ...extra];
  const hits: ThemeHit[] = all.map((t) => {
    const match = (x: string) => t.words.some((w) => has(x, w));
    const inTheme = parts.filter(match);
    const leans = inTheme.flatMap((x) => clauses(x).filter((c) => match(c.text)).map((c) => c.lean));
    const good = leans.filter((l) => l === 1).length;
    const bad = leans.filter((l) => l === -1).length;
    return {
      id: t.id,
      label: t.label,
      ask: t.ask,
      tone: inTheme.length ? toneOf(good, bad) : "quiet",
      mentions: inTheme.length,
      good,
      bad,
      refs: [...new Set(inTheme.flatMap(citedRefs))].sort((a, b) => a - b),
    };
  });
  const covered = hits.filter((h) => h.mentions > 0).sort((a, b) => b.mentions - a.mentions);
  const quiet = hits.filter((h) => h.mentions === 0);
  return { covered, quiet, suggested: suggest(covered, quiet) };
}

export const themeById = (id: string, board?: ThemeBoard) =>
  [...(board?.covered ?? []), ...(board?.quiet ?? [])].find((t) => t.id === id) ?? THEMES.find((t) => t.id === id);
