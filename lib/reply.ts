/** Flashpoint replies can wrap the answer in a JSON envelope and add receipt links inside values. Strip both before parsing. */
export function cleanReply(text: string): string {
  let t = text;
  try {
    const env = JSON.parse(text) as { final_text?: unknown; result?: { final_text?: unknown } };
    const inner = env?.result?.final_text ?? env?.final_text;
    if (typeof inner === "string") t = inner;
  } catch {
    /* not an envelope */
  }
  return t
    .replace(/\[([^[\]]*)\]\(#fp-receipt[^)]*\)/g, "$1") // [59%](#fp-receipt:...) -> 59%
    .replace(/(":\s*)(-?\d+(?:\.\d+)?)\s*%/g, "$1$2"); // "customerScore": 59% -> 59
}

/** Pull the last ```json block (or a bare JSON object) out of a reply. */
export function extractJson(raw: string): unknown {
  const text = cleanReply(raw);
  const blocks = [...text.matchAll(/```json\s*([\s\S]*?)```/g)].map((m) => m[1]);
  const candidates = blocks.length ? blocks.reverse() : [text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)];
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      /* try the next one */
    }
  }
  return undefined;
}

/** Remove the JSON block so the prose reads cleanly. */
export const stripJson = (text: string) => cleanReply(text).replace(/```json[\s\S]*?```/g, "").trim();
