"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { reason } from "@/lib/law";
import {
  INITIAL_SIM,
  SIM_ORDER,
  simReason,
  simSpend,
  simUsed,
  type SimPayment,
} from "@/lib/simulator";
import { prefersReducedMotion, useInView } from "@/hooks/useInView";
import { DecisionMark } from "../DecisionMark";

const vendor = "0x2b9C…5B7c",
  dead = "0x0000…dEaD";
const clauses = [
  { n: 1, text: "No more than 1.00 USDT in one payment." },
  { n: 2, text: "No more than 5.00 USDT in a 24-hour window." },
  { n: 5, text: "No payment above 2.00 USDT, exceptions included." },
  { n: 10, text: `Never ${dead}.` },
  { n: 12, text: "compute: 0.50 USDT in total." },
  { n: 13, text: "An agent that hasn’t checked in for an hour can’t pay." },
];
type Step =
  | { kind: "pay"; payment: SimPayment; label: string; auto?: boolean }
  | { kind: "lapse" | "checkin"; label: string };
type Receipt = {
  seq: number;
  payment: SimPayment;
  code?: number;
  section?: number;
};
const money = (n: number) => (n / 100).toFixed(2);
const payments: Step[] = [
  {
    kind: "pay",
    payment: { amount: 20, category: "data" },
    label: "0.20 data",
  },
  {
    kind: "pay",
    payment: { amount: 150, category: "data" },
    label: "1.50 data",
  },
  {
    kind: "pay",
    payment: { amount: 300, category: "data" },
    label: "3.00 data",
  },
  {
    kind: "pay",
    payment: { amount: 40, category: "compute" },
    label: "0.40 compute",
  },
  {
    kind: "pay",
    payment: { amount: 10, category: "data", denied: true },
    label: "0.10 to denylisted",
  },
];
const intro: Step[] = [
  {
    kind: "pay",
    payment: { amount: 50, category: "compute" },
    label: "0.50 compute",
    auto: true,
  },
  {
    kind: "pay",
    payment: { amount: 150, category: "data" },
    label: "1.50 data",
    auto: true,
  },
  {
    kind: "pay",
    payment: { amount: 10, category: "data", denied: true },
    label: "0.10 denied",
    auto: true,
  },
];

export function Simulator() {
  const [model, setModel] = useState(INITIAL_SIM),
    [marks, setMarks] = useState<Record<number, string>>({}),
    [current, setCurrent] = useState<{
      step: Step;
      checking?: number;
      code?: number;
      section?: number;
      done?: boolean;
    }>(),
    [receipts, setReceipts] = useState<Receipt[]>([]);
  const live = useRef(INITIAL_SIM),
    seq = useRef(0),
    generation = useRef(0),
    queue = useRef<Step[]>([]),
    running = useRef(false),
    auto = useRef(false),
    wake = useRef<() => void>(),
    timer = useRef<ReturnType<typeof setTimeout>>(),
    introTimer = useRef<ReturnType<typeof setTimeout>>(),
    interacted = useRef(false);
  const { ref, inView } = useInView<HTMLElement>(0);
  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    const g = generation.current;
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const done = () => {
          if (timer.current) clearTimeout(timer.current);
          if (wake.current === done) wake.current = undefined;
          resolve();
        };
        timer.current = setTimeout(done, prefersReducedMotion() ? 0 : ms);
        wake.current = done;
      });
    while (queue.current.length && generation.current === g) {
      const step = queue.current.shift()!;
      auto.current = step.kind === "pay" && !!step.auto;
      setMarks({});
      setCurrent({ step });
      if (step.kind !== "pay") {
        live.current =
          step.kind === "lapse"
            ? { ...live.current, now: live.current.now + 7200 }
            : { ...live.current, lastHeartbeat: live.current.now };
        setModel(live.current);
        setMarks({ 13: step.kind === "lapse" ? "fail" : "pass" });
        setCurrent({ step, done: true });
        await wait(1200);
        continue;
      }
      let code: number | undefined, section: number | undefined;
      for (const n of SIM_ORDER) {
        if (generation.current !== g) break;
        setCurrent({ step, checking: n });
        setMarks((m) => ({ ...m, [n]: "checking" }));
        await wait(240);
        if (generation.current !== g) break;
        code = simReason(n, step.payment, live.current);
        const mark = code ? "fail" : "pass";
        setMarks((m) => ({ ...m, [n]: mark }));
        if (code) {
          section = n;
          break;
        }
      }
      if (generation.current !== g) break;
      if (!code) {
        live.current = simSpend(live.current, step.payment);
        setModel(live.current);
      }
      const entry = {
        seq: ++seq.current,
        payment: step.payment,
        code,
        section,
      };
      setReceipts((r) => [entry, ...r].slice(0, 6));
      setCurrent({ step, code, section, done: true });
      await wait(1600);
    }
    if (generation.current === g) {
      running.current = false;
      auto.current = false;
    }
  }, []);
  const interrupt = () => {
    generation.current++;
    running.current = false;
    auto.current = false;
    wake.current?.();
  };
  const enqueue = (step: Step) => {
    interacted.current = true;
    clearTimeout(introTimer.current);
    queue.current = [
      ...queue.current.filter((s) => !(s.kind === "pay" && s.auto)),
      step,
    ];
    if (auto.current) interrupt();
    else if (current?.done) wake.current?.();
    void run();
  };
  const reset = () => {
    interacted.current = true;
    clearTimeout(introTimer.current);
    interrupt();
    queue.current = [];
    live.current = INITIAL_SIM;
    seq.current = 0;
    setModel(INITIAL_SIM);
    setMarks({});
    setCurrent(undefined);
    setReceipts([]);
  };
  useEffect(
    () => () => {
      generation.current++;
      wake.current?.();
    },
    [],
  );
  useEffect(() => {
    if (
      !inView ||
      prefersReducedMotion() ||
      seq.current ||
      running.current ||
      interacted.current
    )
      return;
    introTimer.current = setTimeout(() => {
      if (interacted.current) return;
      queue.current = [...intro];
      void run();
    }, 500);
    return () => clearTimeout(introTimer.current);
  }, [inView, run]);
  const step = current?.step;
  return (
    <section ref={ref} className="sim" aria-labelledby="sim-title">
      <div className="sim-head">
        <h2 className="h3" id="sim-title">
          Try it: ask the agent to pay
        </h2>
        <p className="small muted">
          A simplified simulation with a bound agent and sufficient funds. No
          transaction is sent.
        </p>
      </div>
      <div className="sim-grid">
        <div className="sim-col sim-rules">
          <p className="sim-col-title">The example mandate</p>
          <ol className="sim-clauses">
            {clauses.map((c) => (
              <li
                key={c.n}
                className={`sim-clause ${marks[c.n] ? `is-${marks[c.n]}` : ""}`}
              >
                <span className="clause-n">§{c.n}</span>
                <div>
                  <p className="sim-clause-text">{c.text}</p>
                  {c.n === 2 && (
                    <p className="sim-clause-note">
                      {money(simUsed(model))} used
                    </p>
                  )}
                  {c.n === 12 && (
                    <p className="sim-clause-note">
                      {money(50 - model.envelope)} left
                    </p>
                  )}
                  {c.n === 13 && (
                    <p className="sim-clause-note">
                      Last check-in{" "}
                      {Math.floor((model.now - model.lastHeartbeat) / 60)}{" "}
                      minutes ago
                    </p>
                  )}
                </div>
                <span aria-hidden="true" className="sim-tick">
                  {marks[c.n] === "pass"
                    ? "✓"
                    : marks[c.n] === "fail"
                      ? "✕"
                      : ""}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="sim-col sim-stage">
          <div aria-live="polite">
            <p className="sim-col-title">
              {step?.kind === "pay" ? "The agent asks to" : "Meanwhile"}
            </p>
            <p className="sim-request">
              {!step ? (
                "Choose a request below."
              ) : step.kind === "pay" ? (
                <>
                  pay{" "}
                  <strong className="num">
                    {money(step.payment.amount)} USDT
                  </strong>{" "}
                  to{" "}
                  <span className="hex">
                    {step.payment.denied ? dead : vendor}
                  </span>{" "}
                  for {step.payment.category}
                </>
              ) : step.kind === "lapse" ? (
                "Two hours pass with no check-in."
              ) : (
                "The agent checks in."
              )}
            </p>
          </div>
          <div className="sim-verdict-area" aria-live="polite">
            {step?.kind === "pay" &&
              (!current?.done ? (
                <p className="muted">
                  Checking{" "}
                  {current?.checking ? `§${current.checking}` : "the mandate"}…
                </p>
              ) : (
                <>
                  <p
                    className={`sim-verdict ${current.code ? "is-refuse" : "is-allow"}`}
                  >
                    {current.code ? "Refused" : "Allowed"}
                  </p>
                  <p className="sim-cite">
                    {current.code ? (
                      <>
                        §{current.section}: {reason(current.code).text}.{" "}
                        <span className="code">
                          {reason(current.code).code}
                        </span>
                      </>
                    ) : (
                      "Within the example rules. A simulated receipt is recorded."
                    )}
                  </p>
                </>
              ))}
            {step && step.kind !== "pay" && current?.done && (
              <p className="sim-note">
                {step.kind === "lapse"
                  ? "§13 now refuses this agent until it checks in."
                  : "§13 is met again; other rules still apply."}
              </p>
            )}
          </div>
        </div>
        <div className="sim-col sim-receipts">
          <p className="sim-col-title">Simulated receipts</p>
          {!receipts.length ? (
            <p className="small muted">Decisions appear here.</p>
          ) : (
            <ol className="sim-receipt-list">
              {receipts.map((r) => (
                <li className="sim-receipt" key={r.seq}>
                  <span className="sim-receipt-n">{r.seq}</span>
                  <div>
                    <DecisionMark decision={r.code ? 1 : 0} />
                    <p className="small">
                      {money(r.payment.amount)} USDT to{" "}
                      <span className="hex">
                        {r.payment.denied ? dead : vendor}
                      </span>
                    </p>
                    <p className="small muted">
                      {r.code
                        ? `§${r.section}: ${reason(r.code).text}`
                        : "Within the example rules"}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="sim-controls">
          <div className="sim-group" role="group" aria-label="Ask to pay">
            <span className="sim-group-label">Ask to pay</span>
            {payments.map((p) => (
              <button key={p.label} className="chip" onClick={() => enqueue(p)}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="sim-group" role="group" aria-label="Time">
            <span className="sim-group-label">Time</span>
            <button
              className="chip"
              onClick={() =>
                enqueue({ kind: "lapse", label: "Two hours pass" })
              }
            >
              Two hours pass
            </button>
            <button
              className="chip"
              onClick={() =>
                enqueue({ kind: "checkin", label: "The agent checks in" })
              }
            >
              The agent checks in
            </button>
          </div>
          <button className="chip chip-quiet sim-reset" onClick={reset}>
            Start over
          </button>
        </div>
      </div>
    </section>
  );
}
