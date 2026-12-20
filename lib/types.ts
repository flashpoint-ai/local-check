// The shapes that move through Local Check. Every step returns JSON, so the
// UI, the CLI and your own agent can use the result without parsing prose.

export type MapsPlace = {
  /** The [0], [1] ... number the summary cites. */
  ref: number;
  id: string;
  name: string;
  placeUrl?: string;
  reviewsUrl?: string;
  /** Attribution Google asks you to show with the place. */
  attribution?: string;
};

export type MapsScan = {
  business: string;
  area: string;
  /** The exact text query sent to Google Maps. */
  query: string;
  /** Google's AI summary of the places, built from review insights. It cites places as [0], [1] ... */
  summary: string;
  places: MapsPlace[];
  source: "google-maps" | "demo";
  /** Which Google Maps SKU the call was billed under. */
  sku: "pro" | "essentials" | "none";
  scanned_at: string;
};

export type Tone = "praised" | "mixed" | "complained" | "quiet";

export type ThemeHit = {
  id: string;
  label: string;
  /** What locals would be asked about, in plain words. */
  ask: string;
  tone: Tone;
  /** How many summary sentences touch this theme. */
  mentions: number;
  /** Clauses about this theme that read positive and negative. */
  good: number;
  bad: number;
  /** Which places ([n]) those sentences cite. */
  refs: number[];
};

export type ThemeBoard = {
  /** Themes the reviews talk about, most mentioned first. */
  covered: ThemeHit[];
  /** Themes the reviews never mention. Often the best place to look for gaps. */
  quiet: ThemeHit[];
  /** The themes Local Check suggests testing: complaints, then never-mentioned ones, then mixed. */
  suggested: string[];
};

/** The audience Local Check asks by default. */
export const audienceFor = (business: string, area: string) =>
  `Adults who live or work in or near ${area} and used ${business || "a local business like this"} in the last month`;
