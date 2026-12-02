"use client";
import Link from "next/link";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import type { DecisionLog } from "@/hooks/useMandateLogs";
import { citation, fmtAmount, shortHex } from "@/lib/law";
import { DecisionMark } from "./DecisionMark";
export function ActivityFeed({
  decisions,
  loading,
  error,
  symbol = "",
  limit,
}: {
  decisions: DecisionLog[];
  loading: boolean;
  error?: string;
  symbol?: string;
  limit?: number;
}) {
  const net = useNetwork();
  if (error)
    return <p className="error-text">Couldn’t read decisions: {error}</p>;
  if (!decisions.length)
    return (
      <p className="muted">
        {loading
          ? "Reading decisions from the chain…"
          : "No decisions found from the configured deployment block."}
      </p>
    );
  return (
    <div className="docket">
      <div className="docket-head" aria-hidden="true">
        <span>Receipt</span>
        <span>Decision</span>
        <span>Amount</span>
        <span>To</span>
        <span>Why</span>
        <span>Transaction</span>
      </div>
      <ol>
        {(limit ? decisions.slice(0, limit) : decisions).map((d) => (
          <li key={d.receiptId.toString()} className="docket-row">
            <div className="docket-field">
              <span className="docket-label">Receipt</span>
              <Link className="docket-receipt" href={pathOn(net, `/r/${d.receiptId}`)} aria-label={`Open receipt ${d.receiptId}`}>
                #{d.receiptId.toString()}
              </Link>
            </div>
            <div className="docket-field"><span className="docket-label">Decision</span><DecisionMark decision={d.decision} /></div>
            <div className="docket-field"><span className="docket-label">Amount</span><span className="num">{fmtAmount(d.amount)} {symbol}</span></div>
            <div className="docket-field"><span className="docket-label">To</span><span className="hex is-short" title={d.counterparty}>{shortHex(d.counterparty)}</span></div>
            <div className="docket-field"><span className="docket-label">Why</span><span className="docket-cite">
              {d.decision === 0
                ? "Within the rules"
                : d.decision === 2
                  ? "Approved exception"
                  : d.decision === 1
                    ? citation(d.reasonCode)
                    : "Unknown decision"}
            </span></div>
            <div className="docket-field"><span className="docket-label">Transaction</span>
              <a
                className="docket-tx hex is-short"
                aria-label={`View transaction ${shortHex(d.txHash)} on the explorer. Full hash ${d.txHash}`}
                href={`${net.explorerUrl}/tx/${d.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {shortHex(d.txHash)}
              </a>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
