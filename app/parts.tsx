"use client";

import type { MapsScan, ThemeBoard, ThemeHit } from "@/lib/types";
import type { LocalVerdict, ThemeResult } from "@/lib/verdict";

const TONE_LABEL: Record<ThemeHit["tone"], string> = { praised: "Praised", mixed: "Mixed", complained: "Complaints", quiet: "Never mentioned" };
const GAP_LABEL: Record<ThemeResult["label_gap"], string> = { big: "Big gap", some: "Some gap", covered: "Covered" };

/** Google's summary with each [n] citation linked to its place, and the sources right after it, as Google's terms ask. */
export function ReviewSummary({ scan }: { scan: MapsScan }) {
  const parts = scan.summary.split(/(\[\d+\])/g);
  const demo = scan.source === "demo";
  return (
    <div className="reviews">
      <p className="summary">
        {parts.map((part, i) => {
          const m = part.match(/^\[(\d+)\]$/);
          if (!m) return <span key={i}>{part}</span>;
          const p = scan.places[Number(m[1])];
          return (
            <sup key={i} className="cite-ref">
              {p?.placeUrl ? (
                <a href={p.placeUrl} target="_blank" rel="noreferrer" title={p.name}>
                  {Number(m[1]) + 1}
                </a>
              ) : (
                Number(m[1]) + 1
              )}
            </sup>
          );
        })}
      </p>
      <div className="sources">
        <span className="src-label">{demo ? "Demo data, made-up places" : "Source: Google Maps"}</span>
        <ol>
          {scan.places.map((p) => (
            <li key={p.id}>
              {p.placeUrl ? (
                <a href={p.placeUrl} target="_blank" rel="noreferrer">
                  {p.name}
                </a>
              ) : (
                p.name
              )}
              {p.reviewsUrl && !demo && (
                <>
                  {" "}
                  <a className="muted" href={p.reviewsUrl} target="_blank" rel="noreferrer">
                    reviews
                  </a>
                </>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function ThemePicker({
  board,
  picked,
  bet,
  onToggle,
  onBet,
  locked,
}: {
  board: ThemeBoard;
  picked: string[];
  bet?: string;
  onToggle: (id: string) => void;
  onBet: (id: string) => void;
  locked: boolean;
}) {
  const cols: { title: string; note: string; items: ThemeHit[] }[] = [
    { title: "Reviews praise", note: "Probably covered", items: board.covered.filter((t) => t.tone === "praised") },
    { title: "Reviews complain", note: "Known pain", items: board.covered.filter((t) => t.tone !== "praised") },
    { title: "Reviews never mention", note: "Reviews can't see what doesn't exist yet", items: board.quiet },
  ];
  return (
    <>
      <div className="theme-cols">
        {cols.map((c) => (
          <div key={c.title} className="theme-col">
            <h3>{c.title}</h3>
            <p className="muted">{c.note}</p>
            <div className="chips">
              {c.items.length === 0 && <span className="muted">None</span>}
              {c.items.map((t) => {
                const on = picked.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`chip t-${t.tone}${on ? " on" : ""}`}
                    aria-pressed={on}
                    disabled={locked || (!on && picked.length >= 6)}
                    onClick={() => onToggle(t.id)}
                    title={t.mentions ? `${t.mentions} mention${t.mentions === 1 ? "" : "s"} in the reviews` : "Not in the reviews"}
                  >
                    {on ? "✓ " : "+ "}
                    {t.label}
                    {t.mentions > 0 && <span className="count">{t.mentions}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {picked.length > 0 && (
        <div className="bet">
          <p>
            <b>Your bet:</b> which will locals say is the biggest gap?
          </p>
          <div className="chips">
            {picked.map((id) => {
              const t = [...board.covered, ...board.quiet].find((x) => x.id === id);
              if (!t) return null;
              return (
                <button key={id} type="button" className={`chip bet-chip${bet === id ? " on" : ""}`} aria-pressed={bet === id} disabled={locked} onClick={() => onBet(id)}>
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

export function GapBoard({ v, bet }: { v: LocalVerdict; bet?: string }) {
  const top = v.themes[0];
  const betHit = bet && top && bet === top.id;
  const hidden = v.themes.filter((t) => t.reviewTone === "quiet" && t.label_gap === "big");
  return (
    <div className="gaps">
      <div className="gap-head">
        <div>
          <span className="kicker">Biggest gap</span>
          <p className="big-gap">{top && top.label_gap !== "covered" ? top.label : "No big gaps"}</p>
          {top && (
            <p className="muted">
              {top.importance}% say it matters a lot. {top.satisfied}% say places nearby deliver.
            </p>
          )}
        </div>
        <div className="gap-side">
          {v.wouldSwitch !== undefined && (
            <p>
              <b className="num">{v.wouldSwitch}%</b> would switch to a place that fixed what matters most to them
            </p>
          )}
          {bet && <p className={`bet-result${betHit ? " hit" : ""}`}>{betHit ? "Your bet was right." : `You bet on ${v.themes.find((t) => t.id === bet)?.label.toLowerCase() ?? "another theme"}.`}</p>}
        </div>
      </div>
      {hidden.length > 0 && (
        <p className="hidden-gap">
          <b>Hidden in the reviews:</b> {hidden.map((t) => t.label.toLowerCase()).join(", ")}. Nobody reviews what isn&apos;t there, so only asking people shows it.
        </p>
      )}
      <div className="gap-rows">
        {v.themes.map((t) => (
          <div key={t.id} className={`gap-row g-${t.label_gap}`}>
            <div className="gap-label">
              <strong>{t.label}</strong>
              <span className={`pill g-${t.label_gap}`}>
                {GAP_LABEL[t.label_gap]} {t.gap > 0 ? `+${t.gap}` : t.gap}
              </span>
              <span className="muted small">Reviews: {TONE_LABEL[t.reviewTone].toLowerCase()}</span>
            </div>
            <div className="bars" aria-label={`${t.importance}% say it matters, ${t.satisfied}% say places deliver`}>
              <div className="bar-line">
                <span>Matters</span>
                <div className="track">
                  <i className="b-need" style={{ width: `${t.importance}%` }} />
                </div>
                <b>{t.importance}%</b>
              </div>
              <div className="bar-line">
                <span>Delivered</span>
                <div className="track">
                  <i className="b-have" style={{ width: `${t.satisfied}%` }} />
                </div>
                <b>{t.satisfied}%</b>
              </div>
            </div>
            {t.quote && <p className="quote">&ldquo;{t.quote}&rdquo;</p>}
          </div>
        ))}
      </div>
      {v.missing.length > 0 && (
        <div className="missing">
          <h3>In their own words</h3>
          <ul>
            {v.missing.map((m) => (
              <li key={m.need}>
                <b>{m.share}%</b> {m.need}
                {m.quote && <span className="muted"> &ldquo;{m.quote}&rdquo;</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="fine">
        {v.n} {v.source} respondents. {v.caveats[0] ?? ""}
      </p>
    </div>
  );
}
