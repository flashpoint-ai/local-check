// The demo neighborhood. Every place and review theme here is made up, and so is
// Harbor Flats. Shaped like a Google Maps search_places reply so the rest of the
// app runs the same way in demo and live mode. Demo places have no map links.

import type { MapsScan } from "./types";

export const DEMO = { business: "coffee shops", area: "Harbor Flats, Millbrook" };

export const DEMO_SCAN: MapsScan = {
  business: DEMO.business,
  area: DEMO.area,
  query: `${DEMO.business} in ${DEMO.area}`,
  source: "demo",
  sku: "none",
  scanned_at: "",
  summary: [
    "Harbor Flats has a small but loyal coffee scene.",
    "Kettle & Crane is the local favorite, praised for excellent espresso and friendly baristas who remember regulars [0].",
    "Bluepine Roasters roasts on site and reviewers call its pour-overs the best in town, but the room is tight and seats fill up fast [1].",
    "Low Tide Coffee is quick for grab-and-go orders on the way to the ferry, though weekend lines can be long [2].",
    "Several reviewers say prices have crept up, but most still call the quality worth it [0], [1].",
    "Mill Yard Espresso has fast wifi and plenty of outlets, which makes it popular with laptops on weekday mornings [3].",
    "Hearth Street Café has a cozy atmosphere and good pastries, but reviewers mention it gets noisy and crowded at lunch [4].",
    "Staff at most shops are described as welcoming [0], [2], [4].",
  ].join(" "),
  places: [
    { ref: 0, id: "demo-kettle-crane", name: "Kettle & Crane", attribution: "Demo data" },
    { ref: 1, id: "demo-bluepine", name: "Bluepine Roasters", attribution: "Demo data" },
    { ref: 2, id: "demo-low-tide", name: "Low Tide Coffee", attribution: "Demo data" },
    { ref: 3, id: "demo-mill-yard", name: "Mill Yard Espresso", attribution: "Demo data" },
    { ref: 4, id: "demo-hearth-street", name: "Hearth Street Café", attribution: "Demo data" },
  ],
};
