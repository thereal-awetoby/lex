"use client";
import { useEffect, useState } from "react";
import { prefersReducedMotion, useInView } from "@/hooks/useInView";
import { useExampleUnit } from "@/hooks/useNetwork";
const linesFor = (unit: string) => [
  { who: "agent", text: `can_agent_spend  1.50 ${unit} to 0x2b9C…5B7c, data` },
  { who: "lex", text: "ok: false, reason: OVER_TX_CAP", tone: "is-refuse" },
  { who: "agent", text: `pay  0.50 ${unit} to 0x2b9C…5B7c, compute` },
  { who: "lex", text: "decision: ALLOW, paid: true", tone: "is-allow" },
  { who: "agent", text: `pay_via_relayer  0.20 ${unit} to 0x2b9C…5B7c, data` },
  { who: "lex", text: "paid: true, decision: ALLOW", tone: "is-allow" },
];

const FEATURES = [
  {
    title: "Tools over MCP",
    text: "Check a payment, pay, check in, ask for an exception, use escrow and read receipts.",
  },
  {
    title: "Relayed payments",
    text: "The agent signs an intent and a configured relayer pays gas for submission. Heartbeats still need gas.",
  },
  {
    title: "Escrow until delivery",
    text: "An authorized party attests delivery before release; unattested escrow can be refunded after a timeout.",
  },
  {
    title: "HSP payment carts",
    text: "Pay HashKey Settlement Protocol carts through the same checks; verify merchant identity.",
  },
];
export function AgentSession() {
  const unit = useExampleUnit();
  const LINES = linesFor(unit);
  const TOTAL = LINES.reduce((n, l) => n + l.text.length, 0);
  const { ref, inView } = useInView<HTMLDivElement>(0),
    [shown, setShown] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (prefersReducedMotion()) {
      setShown(TOTAL);
      return;
    }
    const t = setInterval(
      () =>
        setShown((n) => {
          if (n + 1 >= TOTAL) clearInterval(t);
          return Math.min(TOTAL, n + 1);
        }),
      24,
    );
    return () => clearInterval(t);
  }, [inView, TOTAL]);
  let left = shown;
  return (
    <section className="section agents" aria-labelledby="agents-title">
      <div>
        <h2 className="h2" id="agents-title">
          Agents use it as tools
        </h2>
        <p className="section-note">
          An agent connects to the Lex MCP server with its own key. It can ask
          before it pays and learn why a payment is refused.
        </p>
        <dl className="features">
          {FEATURES.map((f) => (
            <div key={f.title}>
              <dt className="h3">{f.title}</dt>
              <dd className="muted">{f.text}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div
        ref={ref}
        className="terminal"
        role="img"
        aria-label="Illustrative session: an agent checks a payment that exceeds its cap, then makes two allowed payments, one through a relayer."
      >
        <p className="terminal-title">Example session · illustrative</p>
        <ol className="terminal-lines" aria-hidden="true">
          {LINES.map((l, i) => {
            const n = Math.max(0, Math.min(l.text.length, left));
            left -= l.text.length;
            if (!n && i > 0) return null;
            return (
              <li className={`terminal-line is-${l.who}`} key={i}>
                <span className="terminal-who">{l.who}</span>
                <span className={l.tone || ""}>
                  {l.text.slice(0, n)}
                  {n < l.text.length && <span className="caret" />}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
