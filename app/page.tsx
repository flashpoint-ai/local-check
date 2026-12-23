"use client";

import { useEffect, useRef, useState } from "react";
import { SAMPLE, EXAMPLES } from "@/data/sample";
import type { StepResult, Step } from "@/lib/check";
import type { MapsScan, ThemeBoard } from "@/lib/types";
import { audienceFor } from "@/lib/types";
import type { LocalVerdict } from "@/lib/verdict";
import { buildBrief } from "@/lib/brief";
import { ReviewSummary, ThemePicker, GapBoard } from "./parts";
import { Handoff } from "./handoff";
import { Credits, FlashpointMark } from "./credits";

type RunState = { scan?: MapsScan; board?: ThemeBoard; conversationId?: string; surveyId?: string };
type Config = { mapsMode: "mock" | "live"; mode: "mock" | "live"; maxPerSession: number };

const SCAN_STATUS = ["Searching Google Maps", "Reading review insights", "Sorting what reviews praise, complain about and skip"];
const FIELD_STEPS: { id: Step; label: string }[] = [
  { id: "design", label: "Drafting one short survey for people nearby" },
  { id: "synthetic", label: "People who match the area answer" },
  { id: "results", label: "Scoring each theme" },
];

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function Home() {
  const [config, setConfig] = useState<Config | null>(null);
  const [business, setBusiness] = useState(SAMPLE.business);
  const [area, setArea] = useState(SAMPLE.area);
  const [audience, setAudience] = useState("");
  const [syntheticSize, setSyntheticSize] = useState(150);
  const [showSettings, setShowSettings] = useState(false);

  const [state, setState] = useState<RunState>({});
  const [picked, setPicked] = useState<string[]>([]);
  const [bet, setBet] = useState<string>();
  const [results, setResults] = useState<Partial<Record<Step, StepResult>>>({});
  const [verdict, setVerdict] = useState<LocalVerdict>();
  const [busy, setBusy] = useState<Step | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);

  const heroRef = useRef<HTMLElement>(null);
  const reviewsRef = useRef<HTMLElement>(null);
  const pickRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLElement>(null);
  const briefRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => {});
  }, []);

  useEffect(() => {
    if (busy !== "scan" && busy !== "themes") return;
    const t = setInterval(() => setTick((n) => n + 1), 900);
    return () => clearInterval(t);
  }, [busy]);

  const reset = () => {
    setResults({});
    setState({});
    setPicked([]);
    setBet(undefined);
    setVerdict(undefined);
    setError(null);
  };

  async function run(step: Step, current: RunState): Promise<RunState | null> {
    setBusy(step);
    setError(null);
    try {
      const res = await fetch(`/api/check/${step}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ business, area, audience, picked, syntheticSize, ...current }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      const r = body as StepResult;
      setResults((prev) => ({ ...prev, [step]: r }));
      if (r.verdict) setVerdict(r.verdict);
      if (r.board) setPicked(r.board.suggested);
      const next: RunState = {
        scan: r.scan ?? current.scan,
        board: r.board ?? current.board,
        conversationId: r.conversationId ?? current.conversationId,
        surveyId: r.surveyId ?? current.surveyId,
      };
      setState(next);
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(null);
    }
  }

  const jump = (ref: React.RefObject<HTMLElement | null>) => {
    const el = ref.current;
    if (!el) return;
    const offset = (barRef.current?.offsetHeight ?? 0) + 16;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: "auto" });
  };
  const scrollTo = (ref: React.RefObject<HTMLElement | null>) => setTimeout(() => jump(ref), 80);

  async function scan() {
    reset();
    scrollTo(reviewsRef);
    const a = await run("scan", {});
    if (!a) return;
    await run("themes", a);
  }

  async function askLocals() {
    let cur: RunState = { ...state, conversationId: undefined, surveyId: undefined };
    setVerdict(undefined);
    setResults((prev) => ({ scan: prev.scan, themes: prev.themes }));
    scrollTo(fieldRef);
    for (const s of FIELD_STEPS) {
      const next = await run(s.id, cur);
      // No conversation means the app handed over the survey prompt instead of running it.
      if (!next?.conversationId) return;
      cur = next;
    }
    scrollTo(fieldRef);
  }

  const toggle = (id: string) => {
    setResults((p) => ({ scan: p.scan, themes: p.themes }));
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    if (bet === id) setBet(undefined);
  };

  const live = config && (config.mapsMode === "live" || config.mode === "live");
  const working = !!busy;
  const { scan: mapScan, board } = state;
  const fieldIdx = FIELD_STEPS.findIndex((s) => s.id === busy);
  const asked = !!verdict || fieldIdx >= 0;
  const brief = mapScan && board ? buildBrief(mapScan, board, verdict) : "";
  const who = audience.trim() || audienceFor(business, area);

  return (
    <main className="board">
      <nav className="topbar" ref={barRef}>
        <div className="brand">
          <FlashpointMark />
          Local Check
        </div>
        <ol className="progress-nav" aria-label="Jump to a section">
          <li>
            <button onClick={() => jump(heroRef)}>Place</button>
          </li>
          <li className={mapScan ? "done" : busy === "scan" ? "now" : ""}>
            <button onClick={() => jump(reviewsRef)} disabled={!mapScan && busy !== "scan"}>Reviews</button>
          </li>
          <li className={board ? "done" : ""}>
            <button onClick={() => jump(pickRef)} disabled={!board}>Themes</button>
          </li>
          <li className={verdict ? "done" : fieldIdx >= 0 ? "now" : ""}>
            <button onClick={() => jump(fieldRef)} disabled={!board}>Locals</button>
          </li>
          <li className={board ? "done" : ""}>
            <button onClick={() => jump(briefRef)} disabled={!board}>Brief</button>
          </li>
        </ol>
        <span className={`mode${live ? " live" : ""}`}>
          {live ? (
            `Live: ${[config?.mapsMode === "live" && "Maps", config?.mode === "live" && "Flashpoint"].filter(Boolean).join(" + ")}`
          ) : (
            <>
              Demo<span className="mode-long">: made-up area</span>, no spend
            </>
          )}
        </span>
      </nav>

      <section className="hero panel" ref={heroRef}>
        <h1>What&apos;s missing around here?</h1>
        <p className="lede">
          Pick a kind of place and an area. Local Check reads what Google Maps reviews say about it for free, then asks people who live there what none of those places give them.
        </p>
        <form
          className="search local"
          onSubmit={(e) => {
            e.preventDefault();
            if (!working) scan();
          }}
        >
          <input aria-label="Kind of place" value={business} placeholder="coffee shops" onChange={(e) => (setBusiness(e.target.value.slice(0, 60)), reset())} />
          <span className="in" aria-hidden>
            in
          </span>
          <input aria-label="Area" value={area} placeholder="Durham, NC" onChange={(e) => (setArea(e.target.value.slice(0, 80)), reset())} />
          <button type="submit" className="go" disabled={working || !business.trim() || !area.trim()}>
            {busy === "scan" || busy === "themes" ? "Reading reviews..." : mapScan ? "Scan again" : "Scan reviews"}
          </button>
        </form>
        <div className="hero-row">
          <div className="examples">
            {config?.mapsMode === "live" &&
              EXAMPLES.map((ex) => (
                <button
                  key={ex.business + ex.area}
                  type="button"
                  className={business === ex.business && area === ex.area ? "on" : ""}
                  onClick={() => (setBusiness(ex.business), setArea(ex.area), reset())}
                >
                  {ex.business}, {ex.area}
                </button>
              ))}
          </div>
          <button type="button" className="link" onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings}>
            {showSettings ? "Hide" : "Who to ask"}
          </button>
        </div>
        {showSettings && (
          <div className="settings">
            <label className="wide">
              People to ask (leave empty for the default)
              <input value={audience} placeholder={audienceFor(business, area)} onChange={(e) => setAudience(e.target.value)} />
            </label>
            <label>
              Synthetic respondents
              <input type="number" min={20} max={200} value={syntheticSize} onChange={(e) => setSyntheticSize(Math.max(20, Math.min(200, Number(e.target.value) || 150)))} />
            </label>
          </div>
        )}
        {config?.mapsMode !== "live" && (business !== SAMPLE.business || area !== SAMPLE.area) && (
          <p className="note">Demo mode always shows Harbor Flats, a made-up neighborhood. To scan a real area, add <code>GOOGLE_MAPS_API_KEY</code> to <code>.env.local</code>. The first 5,000 scans a month are free.</p>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      {!mapScan && busy !== "scan" && (
        <section className="how" aria-label="How it works">
          <div>
            <strong>Free: what reviews say</strong>
            <p>Google Maps&apos; agent tools summarize review insights for every matching place in the area. Free for the first 5,000 scans a month.</p>
          </div>
          <div>
            <strong>Free: the theme board</strong>
            <p>Local Check sorts the reviews into what people praise, what they complain about, and what nobody mentions at all.</p>
          </div>
          <div>
            <strong>Flashpoint: the locals</strong>
            <p>Make your bet, then one short survey asks people nearby what matters and what they can&apos;t get. You get a one-page brief.</p>
          </div>
        </section>
      )}

      {(mapScan || busy === "scan") && (
        <section className="phase panel" ref={reviewsRef}>
          <h2>{mapScan ? `What reviews say about ${mapScan.business} in ${mapScan.area}` : "Reading the reviews"}</h2>
          {!mapScan ? (
            <div className="working">
              <span className="spinner" aria-hidden />
              {SCAN_STATUS[tick % SCAN_STATUS.length]}
            </div>
          ) : (
            <ReviewSummary scan={mapScan} />
          )}
        </section>
      )}

      {mapScan && board && (
        <section className="phase panel" ref={pickRef}>
          <div className="call-head">
            <h2>Pick what to ask about</h2>
            <p>{picked.length} of 6 picked</p>
          </div>
          <ThemePicker board={board} picked={picked} bet={bet} onToggle={toggle} onBet={setBet} locked={working || asked} />
        </section>
      )}

      {mapScan && board && (
        <section className="phase panel" ref={fieldRef}>
          <div className="call-head">
            <h2>{verdict ? "What locals say is missing" : "Ask the locals"}</h2>
          </div>
          {verdict && <GapBoard v={verdict} bet={bet} />}
          {!verdict ? (
            fieldIdx >= 0 ? (
              <ol className="field-steps">
                {FIELD_STEPS.map((s, i) => (
                  <li key={s.id} className={results[s.id] ? "done" : i === fieldIdx ? "now" : ""}>
                    <span className="dot" aria-hidden>
                      {results[s.id] ? "✓" : ""}
                    </span>
                    {s.label}
                  </li>
                ))}
              </ol>
            ) : results.design?.handoff ? (
              <Handoff prompt={results.design.handoff} />
            ) : (
              <div className="cta-band">
                <p>
                  One survey of <b>{who.charAt(0).toLowerCase() + who.slice(1)}</b> checks {picked.length} theme{picked.length === 1 ? "" : "s"}
                  {config?.mode === "live" ? ", about 1.60 USDC on Flashpoint" : ". No spend"}.
                </p>
                <button className="go people" onClick={askLocals} disabled={working || picked.length === 0}>
                  Ask locals
                </button>
              </div>
            )
          ) : (
            <div className="cta-band">
              {results.real ? (
                <pre>{results.real.text}</pre>
              ) : (
                <>
                  <p>Those were synthetic respondents. Get a quote to ask real people nearby. In live mode, the quote costs 0.50 USDC. Recruiting costs extra, and you approve it first.</p>
                  <div className="sheet-actions">
                    <button className="ghost" disabled={working} onClick={() => (setVerdict(undefined), setResults((p) => ({ scan: p.scan, themes: p.themes })))}>
                      Change themes
                    </button>
                    <button className="go people" disabled={working} onClick={() => run("real", state)}>
                      {busy === "real" ? "Getting quote..." : "Get a quote"}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {mapScan && board && (
        <section className="phase panel" ref={briefRef}>
          <div className="call-head">
            <h2>The brief</h2>
            <div className="sheet-actions">
              <button className="ghost" onClick={() => download(`local-check-${slug(mapScan.business)}-${slug(mapScan.area)}.md`, brief)}>
                Download
              </button>
              <button className="ghost" onClick={() => navigator.clipboard?.writeText(brief).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)))}>
                {copied ? "Copied" : "Copy Markdown"}
              </button>
            </div>
          </div>
          <pre className="brief-md">{brief}</pre>
        </section>
      )}

      <section className="panel closing">
        {Object.keys(results).length > 0 && (
          <details className="dev">
            <summary>For developers: every prompt and raw reply</summary>
            {(Object.entries(results) as [Step, StepResult][]).map(([step, r]) => (
              <details key={step}>
                <summary>
                  <code>{step}</code> {r.tool}
                  {r.mode === "live" && r.costUsdc ? `, ${r.costUsdc.toFixed(2)} USDC` : ""}
                </summary>
                <pre>{r.text}</pre>
                <pre className="brief">{r.brief}</pre>
              </details>
            ))}
          </details>
        )}
        <footer>
          Reviews from <a href="https://developers.google.com/maps/ai/maps-experience-agent-tools">Google Maps agent tools</a>, people on the{" "}
          <a href="https://docs.flashpoint.ai">Flashpoint MCP</a>. Google Maps text is shown here and never sent to a model or to Flashpoint. Live mode never confirms a quote or recruits real people for you.
          <Credits repo="local-check" />
        </footer>
      </section>
    </main>
  );
}
