"use client";
import { useState } from "react";
import Link from "next/link";
import { useInView } from "@/hooks/useInView";
import type { DecisionLog } from "@/hooks/useMandateLogs";
import { pathOn } from "@/config/contracts";
import { useExampleUnit, useNetwork } from "@/hooks/useNetwork";
import { VERDICT, decisionKind, fmtAmount, reason, shortHex } from "@/lib/law";
import { Seal } from "../Seal";
const PARTS = [
  {
    id: "verdict",
    title: "The verdict",
    label: "Verdict",
    text: "Allowed, refused, or paid under an approved exception.",
  },
  {
    id: "section",
    title: "The section",
    label: "Section",
    text: "A refusal can name the rule it broke on the mandate’s page.",
  },
  {
    id: "code",
    title: "The reason code",
    label: "Reason code",
    text: "The contract’s reason code helps agents and scripts understand the decision.",
  },
  {
    id: "seal",
    title: "The seal",
    label: "Seal",
    text: "Drawn from the policy hash recorded on this receipt.",
  },
  {
    id: "tx",
    title: "The transaction",
    label: "Transaction",
    text: "The receipt is recorded in the transaction that made the decision.",
  },
] as const;
type Part = (typeof PARTS)[number]["id"];
export function ReceiptAnatomy({
  decision,
  mandateId,
  symbol,
  policyHash,
}: {
  decision?: DecisionLog;
  mandateId?: bigint;
  symbol: string;
  policyHash?: `0x${string}`;
}) {
  const net = useNetwork(),
    unit = useExampleUnit(),
    { ref, inView } = useInView<HTMLDivElement>(0.3);
  const [active, setActive] = useState<Part>("verdict");
  const selected = PARTS.find((part) => part.id === active)!;
  const kind = decisionKind(decision?.decision ?? 1),
    why = reason(decision?.reasonCode ?? 2);
  const text =
    kind === "refuse"
      ? why.section
        ? `Rule ${why.section}: ${why.text}.`
        : `${why.text}.`
      : kind === "allow"
        ? "Within the rules."
        : kind === "exception"
          ? "Paid under an approved exception."
          : "Unknown decision.";
  return (
    <section className="section anatomy" aria-labelledby="anatomy-title">
      <div className="anatomy-copy">
        <h2 className="h2" id="anatomy-title">
          Every recorded decision is a receipt
        </h2>
        <p className="section-note">
          Authorized payment attempts can be allowed or refused and recorded
          on-chain. Anyone can open a receipt without a wallet; attempts that
          revert may not produce one.
        </p>
      </div>
      <div className="parts">
        <p className="parts-prompt" id="receipt-parts-label">Explore the receipt</p>
        <div className="parts-controls" role="group" aria-labelledby="receipt-parts-label">
          {PARTS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="part-button"
              aria-pressed={active === p.id}
              aria-controls="receipt-example"
              onClick={() => setActive(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="part-detail" aria-live="polite" aria-atomic="true">
          <p className="part-detail-title">{selected.title}</p>
          <p>{selected.text}</p>
        </div>
      </div>
      <div
        ref={ref}
        id="receipt-example"
        className={`anatomy-card${active ? ` show-${active}` : ""}`}
      >
        <p className="doc-kicker">
          {decision
            ? `Receipt ${decision.receiptId}, mandate ${mandateId}`
            : "An example receipt"}
        </p>
        <p className={`anatomy-verdict is-${kind}`} data-part="verdict">
          {VERDICT[kind]}
        </p>
        <p className="cite">
          <span data-part="section">{text}</span>{" "}
          <span className="code" data-part="code">
            {decision ? why.code : "OVER_TX_CAP"}
          </span>
        </p>
        <p className="amount-line">
          <strong className="num">
            {decision ? fmtAmount(decision.amount) : "1.50"}{" "}
            {decision ? symbol : unit}
          </strong>{" "}
          to{" "}
          <span className="hex is-short">
            {decision ? shortHex(decision.counterparty) : "0x2b9C…5B7c"}
          </span>
        </p>
        <div className="anatomy-foot">
          <span data-part="seal" className="anatomy-seal">
            {inView && policyHash ? (
              <Seal hash={policyHash} size={150} animate />
            ) : (
              <span className="seal-placeholder">
                {decision ? "Receipt seal unavailable" : ""}
              </span>
            )}
          </span>
          <div data-part="tx">
            <p className="small muted">Transaction</p>
            {decision ? (
              <a
                className="hex"
                href={`${net.explorerUrl}/tx/${decision.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {shortHex(decision.txHash)}
              </a>
            ) : (
              <span className="hex muted">Example only</span>
            )}
          </div>
        </div>
        {decision && (
          <p className="small">
            <Link href={pathOn(net, `/r/${decision.receiptId}`)}>
              Open this receipt
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}
