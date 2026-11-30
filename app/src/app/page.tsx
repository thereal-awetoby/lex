"use client";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Seal } from "@/components/Seal";
import { ActivityFeed } from "@/components/ActivityFeed";
import { useMandateRead, useReceipt } from "@/hooks/useMandate";
import { useMandateLogs } from "@/hooks/useMandateLogs";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import {
  VERDICT,
  citation,
  decisionKind,
  fmtAmount,
  shortHex,
  tokenSymbol,
} from "@/lib/law";
export default function Home() {
  const net = useNetwork();
  const demoId = net.mandate ? net.demoMandateId : undefined;
  const { data } = useMandateRead(demoId);
  const logs = useMandateLogs(demoId);
  const latest = logs.decisions[0];
  const { data: receipt } = useReceipt(latest?.receiptId);
  const symbol = tokenSymbol((data as any)?.[2], net.tokens);
  const policyHash = receipt?.policyHash;
  return (
    <Shell current="home">
      {!net.mandate && <p className="notice">{net.label} has no configured Mandate contract.</p>}
      <section className="hero">
        <div className="hero-copy">
          <h1 className="title">Give an AI agent a budget it can’t exceed.</h1>
          <p className="lead">
            An owner funds a mandate on HashKey Chain and binds agent keys to
            it. The contract checks authorized payment attempts against the
            owner’s rules and records decisions as receipts.
          </p>
          <div className="actions">
            {demoId !== undefined && (
              <Link className="btn" href={pathOn(net, `/m/${demoId}`)}>
                Open the demo mandate
              </Link>
            )}
            <Link
              className={`btn${demoId !== undefined ? " btn-quiet" : ""}`}
              href={pathOn(net, "/console")}
            >
              Open the console
            </Link>
          </div>
        </div>
        {demoId !== undefined && (
          <aside className="slip" aria-label="Latest decision">
            {policyHash && (
              <Seal hash={policyHash} size={190} className="slip-seal" />
            )}
            <p className="slip-label">
              Latest decision on mandate {demoId.toString()}
            </p>
            {logs.error ? (
              <p className="error-text">
                Couldn’t read decisions: {logs.error}
              </p>
            ) : !latest ? (
              <p className="slip-cite">
                {logs.loading
                  ? "Reading from the chain…"
                  : "No decisions found."}
              </p>
            ) : (
              <>
                <p
                  className={`slip-verdict is-${decisionKind(latest.decision)}`}
                >
                  {VERDICT[decisionKind(latest.decision)]}
                </p>
                <p className="slip-amount">
                  {fmtAmount(latest.amount)} {symbol} to{" "}
                  <span className="hex is-short" title={latest.counterparty}>
                    {shortHex(latest.counterparty)}
                  </span>
                </p>
                <p className="slip-cite">
                  {latest.decision === 0
                    ? "Within the rules."
                    : latest.decision === 2
                      ? "Paid under an approved exception."
                      : latest.decision === 1
                        ? `${citation(latest.reasonCode)}.`
                        : "Unknown decision."}
                </p>
                <div className="slip-foot">
                  <Link href={pathOn(net, `/r/${latest.receiptId}`)}>
                    Receipt {latest.receiptId.toString()}
                  </Link>
                  <a
                    href={`${net.explorerUrl}/tx/${latest.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Transaction {shortHex(latest.txHash)}
                  </a>
                </div>
              </>
            )}
          </aside>
        )}
      </section>
      {demoId !== undefined && logs.decisions.length > 1 && (
        <section className="section">
          <div className="section-head">
            <h2 className="h2">
              Recent decisions on mandate {demoId.toString()}
            </h2>
            <Link href={pathOn(net, `/m/${demoId}`)}>Rules and decisions</Link>
          </div>
          <ActivityFeed
            decisions={logs.decisions}
            loading={logs.loading}
            error={logs.error}
            symbol={symbol}
            limit={6}
          />
        </section>
      )}
    </Shell>
  );
}
