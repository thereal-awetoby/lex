"use client";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { ActivityFeed } from "@/components/ActivityFeed";
import { Simulator } from "@/components/landing/Simulator";
import { ReceiptAnatomy } from "@/components/landing/ReceiptAnatomy";
import { RuleSeal } from "@/components/landing/RuleSeal";
import { AgentSession } from "@/components/landing/AgentSession";
import { useMandateRead, useReceipt } from "@/hooks/useMandate";
import { useMandateLogs } from "@/hooks/useMandateLogs";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import { tokenSymbol } from "@/lib/law";
import { EXAMPLE_HASH, type FullRules } from "@/lib/policySeal";

const SOURCE_URL = "https://github.com/thereal-awetoby/lex";
export default function Home() {
  const net = useNetwork(),
    demoId = net.mandate ? net.demoMandateId : undefined;
  const { data } = useMandateRead(demoId),
    logs = useMandateLogs(demoId);
  const candidate = data as any;
  const mandate =
    candidate?.[0] &&
    candidate[0].toLowerCase() !== "0x0000000000000000000000000000000000000000"
      ? candidate
      : undefined;
  const symbol = tokenSymbol(mandate?.[2], net.tokens) || "tokens";
  const policyHash = mandate?.[4] as `0x${string}` | undefined,
    rules = mandate?.[5] as FullRules | undefined;
  const featured =
    logs.decisions.find((d) => d.decision === 1) ?? logs.decisions[0];
  const { data: receipt } = useReceipt(featured?.receiptId);
  // Never label a current or example hash as a historical receipt's policy hash.
  const featuredHash =
    featured && receipt?.receiptId === featured.receiptId
      ? receipt.policyHash
      : featured
        ? undefined
        : EXAMPLE_HASH;
  return (
    <Shell current="home">
      {!net.mandate && (
        <p className="notice">
          {net.label} has no configured Mandate contract.
        </p>
      )}
      <section className="landing-hero">
        <div className="landing-intro">
          <h1 className="title landing-title">
            Give an AI agent a budget it can’t exceed.
          </h1>
          <div className="landing-lede">
            <p className="lead">
              An owner funds a mandate on HashKey Chain and binds agent keys to
              it. The contract checks authorized payment attempts against the
              owner’s rules and records decisions as receipts.
            </p>
            <div className="actions">
              {demoId !== undefined && (
                <Link href={pathOn(net, `/m/${demoId}`)} className="btn">
                  Open the demo mandate
                </Link>
              )}
              <Link
                href={pathOn(net, "/console")}
                className={demoId !== undefined ? "btn btn-quiet" : "btn"}
              >
                Open the console
              </Link>
            </div>
          </div>
        </div>
        <Simulator />
      </section>
      <ReceiptAnatomy
        decision={featured}
        mandateId={demoId}
        symbol={symbol}
        policyHash={featuredHash}
      />
      <RuleSeal
        key={`${net.key}:${demoId ?? "example"}:${policyHash ?? "loading"}`}
        mandateId={demoId}
        rules={rules}
        policyHash={policyHash}
        symbol={rules ? symbol : "USDT"}
      />
      <AgentSession />
      {demoId !== undefined && (
        <section className="section" aria-labelledby="live-title">
          <div className="section-head">
            <div>
              <h2 className="h2" id="live-title">
                Live on HashKey Chain{net.key === "testnet" ? " testnet" : ""}
              </h2>
              <p className="section-note">
                Decisions on mandate {demoId.toString()}, read from the
                configured chain.
              </p>
            </div>
          </div>
          <ActivityFeed
            decisions={logs.decisions}
            loading={logs.loading}
            error={logs.error}
            symbol={symbol}
            limit={5}
          />
          <p className="link-row">
            <Link href={pathOn(net, `/m/${demoId}`)}>
              Mandate {demoId.toString()}: rules and decisions
            </Link>
            <a
              href={`${net.explorerUrl}/address/${net.mandate}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Contract on the explorer
            </a>
            <a
              href={`${SOURCE_URL}/blob/main/docs/${net.key === "testnet" ? "TESTNET" : "MAINNET"}_PROOFS.md`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {net.key === "testnet" ? "Testnet proof status" : "Mainnet proof status"}
            </a>
          </p>
        </section>
      )}
      <section className="closing" aria-labelledby="closing-title">
        <h2 className="title" id="closing-title">
          Set up a mandate
        </h2>
        <p className="lead">
          In the console, write the rules, bind your agent’s key and fund the
          mandate. The contract applies the rules to authorized payment attempts
          and keeps the record.
        </p>
        <div className="actions">
          <Link href={pathOn(net, "/console")} className="btn">
            Open the console
          </Link>
          <a
            href={SOURCE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-quiet"
          >
            Read the code
          </a>
        </div>
      </section>
    </Shell>
  );
}
