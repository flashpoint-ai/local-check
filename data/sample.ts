// The demo input. In demo mode every search shows the same made-up neighborhood,
// Harbor Flats, so you can click through without keys. Swap in your own.

import { DEMO } from "@/lib/mock-maps";

export const SAMPLE = { business: DEMO.business, area: DEMO.area };

/** Searches offered as examples when Google Maps is live. Any kind of place and area works. */
export const EXAMPLES = [
  { business: "coffee shops", area: "Durham, NC" },
  { business: "gyms", area: "Austin, TX" },
  { business: "pet groomers", area: "Denver, CO" },
  { business: "ramen restaurants", area: "Portland, OR" },
];
