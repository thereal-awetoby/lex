"use client";
import { useEffect, useRef, useState } from "react";
import { reason } from "@/lib/law";
import { INITIAL_SIM, SIM_ORDER, SIM_WALKTHROUGH, simReason, simSpend, simUsed } from "@/lib/simulator";
import { prefersReducedMotion, useInView } from "@/hooks/useInView";
import { useExampleUnit } from "@/hooks/useNetwork";
import { DecisionMark } from "../DecisionMark";

const vendor = "0x2b9C…5B7c", dead = "0x0000…dEaD";
const clausesFor = (unit: string) => [
  { n: 1, text: `No more than 1.00 ${unit} in one payment.` },
  { n: 2, text: `No more than 5.00 ${unit} in a 24-hour window.` },
  { n: 5, text: `No payment above 2.00 ${unit}, exceptions included.` },
  { n: 10, text: `Never ${dead}.` },
  { n: 12, text: `compute: 0.50 ${unit} in total.` },
  { n: 13, text: "An agent that hasn’t checked in for an hour can’t pay." },
];
const money = (n: number) => (n / 100).toFixed(2);

// The example order is editorial; within each example, checks follow contract precedence.
function outcome(scene: typeof SIM_WALKTHROUGH[number]) {
  for (const section of SIM_ORDER) {
    const code = simReason(section, scene.payment, scene.model);
    if (code) return { section, code };
  }
  return undefined;
}

export function Simulator() {
  const unit = useExampleUnit();
  const clauses = clausesFor(unit);
  const [sceneIndex, setSceneIndex] = useState(0);
  // -1 introduces the example, 0..5 check rules, 6 shows the decision.
  const [phase, setPhase] = useState(-1);
  const [playback, setPlayback] = useState<"waiting" | "playing" | "paused">("waiting");
  const [visible, setVisible] = useState(true);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const board = useRef<HTMLElement>(null);
  const interacted = useRef(false);
  const { ref, inView } = useInView<HTMLDivElement>(0.6);
  const scene = SIM_WALKTHROUGH[sceneIndex];
  const result = outcome(scene);
  const checking = phase >= 0 && phase < SIM_ORDER.length ? SIM_ORDER[phase] : undefined;
  const shown = playback !== "waiting";
  const model = shown ? (phase === SIM_ORDER.length && !result ? simSpend(scene.model, scene.payment) : scene.model) : INITIAL_SIM;

  useEffect(() => {
    if (!board.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(board.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || !visible || interacted.current || prefersReducedMotion()) return;
    const timer = setTimeout(() => setPlayback("playing"), 500);
    return () => clearTimeout(timer);
  }, [inView, visible]);

  useEffect(() => {
    if (playback !== "playing" || !visible) return;
    const delay = phase === -1 ? 1800 : phase === SIM_ORDER.length ? 3600 : 420;
    const timer = setTimeout(() => {
      if (phase === SIM_ORDER.length) {
        setSceneIndex((i) => (i + 1) % SIM_WALKTHROUGH.length);
        setPhase(-1);
      } else if (phase >= 0 && simReason(SIM_ORDER[phase], scene.payment, scene.model)) {
        setPhase(SIM_ORDER.length);
      } else {
        setPhase((p) => p + 1);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [playback, visible, phase, scene]);

  const toggle = () => {
    interacted.current = true;
    setPlayback((p) => p === "playing" ? "paused" : "playing");
  };
  const replay = () => {
    interacted.current = true;
    setSceneIndex(0);
    setPhase(-1);
    setPlayback("playing");
  };
  const featuredRule = clauses.find(c => c.n === scene.rule)!;
  const completed = shown ? sceneIndex + (phase === SIM_ORDER.length ? 1 : 0) : 0;
  const recent = SIM_WALKTHROUGH.slice(Math.max(0, completed - 3), completed).map((item, i) => ({ item, seq: Math.max(0, completed - 3) + i + 1, result: outcome(item) })).reverse();
  return (
    <section ref={board} className="sim" aria-labelledby="sim-title">
      <div ref={ref} className="sim-head">
        <div>
          <p className="sim-eyebrow">A guided simulation</p>
          <h2 className="h2" id="sim-title">See the rules in action</h2>
          <p className="small muted">Watch each example from start to finish. No real payments are made.</p>
        </div>
        <div className="sim-playback-controls" role="group" aria-label="Walkthrough playback">
          <button type="button" className="sim-playback" onClick={toggle}>
            {playback === "playing" ? "Pause walkthrough" : playback === "paused" ? "Resume walkthrough" : "Play walkthrough"}
          </button>
          {shown && <button type="button" className="sim-replay" onClick={replay}>Start over</button>}
        </div>
      </div>
      <div className="sim-grid">
        <div className="sim-col sim-stage">
          <div>
            <p className="sim-col-title">{shown ? `Example ${sceneIndex + 1} of ${SIM_WALKTHROUGH.length} · Rule ${scene.rule}` : "Walkthrough"}</p>
            {!shown ? <p className="sim-request">Press play to see how the rules guide each payment.</p> : <>
              <p className="sim-context">{scene.context.replaceAll("{unit}", unit)}</p>
              <p className="sim-request">The agent asks to pay <strong className="num">{money(scene.payment.amount)} {unit}</strong> to <span className="hex">{scene.payment.denied ? dead : vendor}</span> for {scene.payment.category}.</p>
            </>}
          </div>
          <div className="sim-verdict-area">
            {shown && (phase < SIM_ORDER.length ? (
              <p className="muted">{checking ? `Checking Rule ${checking}…` : "Preparing the example…"}</p>
            ) : <>
              <p className={`sim-verdict ${result ? "is-refuse" : "is-allow"}`}>{result ? "Refused" : "Allowed"}</p>
              <p className="sim-cite">{result ? <>Rule {result.section}: {reason(result.code).text}. <span className="code">{reason(result.code).code}</span></> : "Within the example rules. A simulated receipt is recorded."}</p>
            </>)}
          </div>
          {shown && <div className={`sim-mobile-focus${phase === SIM_ORDER.length && result ? " is-refuse" : ""}`}>
            <span className="sim-mobile-focus-label">Rule {featuredRule.n}</span>
            <p>{featuredRule.text}</p>
          </div>}
        </div>
        <div className={`sim-col sim-rules${rulesOpen ? " is-expanded" : ""}`}>
          <p className="sim-col-title sim-desktop-title">The example mandate</p>
          <button className="sim-disclosure" type="button" aria-expanded={rulesOpen} aria-controls="sim-rule-list" onClick={() => setRulesOpen(open => !open)}>
            <span>Example mandate <span className="sim-disclosure-count">6 rules</span></span><span aria-hidden="true">{rulesOpen ? "−" : "+"}</span>
          </button>
          <ol id="sim-rule-list" className="sim-clauses">
            {clauses.map((c) => {
              const index = SIM_ORDER.indexOf(c.n as typeof SIM_ORDER[number]);
              const failed = result?.section === c.n && phase === SIM_ORDER.length;
              const passed = shown && (phase === SIM_ORDER.length ? (!result || index < SIM_ORDER.indexOf(result.section as typeof SIM_ORDER[number])) : index < phase);
              const mark = failed ? "fail" : checking === c.n && shown ? "checking" : passed ? "pass" : "";
              return <li key={c.n} className={`sim-clause ${mark ? `is-${mark}` : ""}`}>
                <span className="clause-n">Rule {c.n}</span>
                <div>
                  <p className="sim-clause-text">{c.text}</p>
                  {c.n === 2 && <p className="sim-clause-note">{money(simUsed(model))} used</p>}
                  {c.n === 12 && <p className="sim-clause-note">{money(50 - model.envelope)} left</p>}
                  {c.n === 13 && <p className="sim-clause-note">Last check-in {Math.floor((model.now - model.lastHeartbeat) / 60)} minutes ago</p>}
                </div>
                <span aria-hidden="true" className="sim-tick">{mark === "pass" ? "✓" : mark === "fail" ? "✕" : ""}</span>
              </li>;
            })}
          </ol>
        </div>
        <div className={`sim-col sim-receipts${receiptsOpen ? " is-expanded" : ""}`}>
          <p className="sim-col-title sim-desktop-title">Simulated receipts</p>
          <button className="sim-disclosure" type="button" aria-expanded={receiptsOpen} aria-controls="sim-receipt-content" onClick={() => setReceiptsOpen(open => !open)}>
            <span>Simulated receipts <span className="sim-disclosure-count">{recent.length ? `${recent.length} recent` : "None yet"}</span></span><span aria-hidden="true">{receiptsOpen ? "−" : "+"}</span>
          </button>
          <div id="sim-receipt-content" className="sim-receipt-content">
          {!recent.length ? <p className="small muted">Decisions appear here.</p> : <ol className="sim-receipt-list">
            {recent.map(({item, seq, result: decision}) => <li className="sim-receipt" key={seq}>
              <span className="sim-receipt-n">{seq}</span>
              <div>
                <DecisionMark decision={decision ? 1 : 0} />
                <p className="small">{money(item.payment.amount)} {unit} to <span className="hex">{item.payment.denied ? dead : vendor}</span></p>
                <p className="small muted">{decision ? `Rule ${decision.section}: ${reason(decision.code).text}` : "Within the example rules"}</p>
              </div>
            </li>)}
          </ol>}
          </div>
        </div>
      </div>
      <p className="sim-footer">Each example starts with its own simulated history. The agent is bound and funded; checks follow the contract’s priority order.</p>
    </section>
  );
}
