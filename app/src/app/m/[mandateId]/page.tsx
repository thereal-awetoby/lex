"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { isAddress, parseUnits } from "viem";
import { encodeCategory } from "@lex/sdk";
import { useCanSpend, useMandateRead } from "@/hooks/useMandate";
import { useMandateLogs } from "@/hooks/useMandateLogs";
import { useMandateState } from "@/hooks/useMandateState";
import { ActivityFeed } from "@/components/ActivityFeed";
import { DecisionMark } from "@/components/DecisionMark";
import { LimitsSummary } from "@/components/LimitsSummary";
import { Message } from "@/components/Message";
import { Seal } from "@/components/Seal";
import { Shell } from "@/components/Shell";
import { Statute } from "@/components/Statute";
import { PendingChange } from "@/components/RuleChange";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import { fmtAmount, reason, shortHex, tokenSymbol } from "@/lib/law";
const ZERO = "0x0000000000000000000000000000000000000000";
export default function MandatePublicPage() {
  const net = useNetwork();
  const raw = useParams().mandateId as string | undefined;
  const id =
    raw &&
    /^\d{1,78}$/.test(raw) &&
    BigInt(raw) > 0n &&
    BigInt(raw) < 2n ** 256n
      ? BigInt(raw)
      : undefined;
  const { data, isLoading, error } = useMandateRead(id);
  const logs = useMandateLogs(id);
  const {
    state,
    error: stateError,
    loading: stateLoading,
  } = useMandateState(id);
  if (!net.mandate) return <Message title={`${net.label} is not configured`} text="No Mandate contract is configured on this network." />;
  if (id === undefined)
    return (
      <Message
        title="That isn’t a mandate number"
        text="Mandate numbers are positive whole numbers."
      />
    );
  if (isLoading)
    return (
      <Message
        title={`Mandate ${raw}`}
        text="Reading it from the chain…"
        back={false}
      />
    );
  if (error)
    return <Message title="Couldn’t read the mandate" text={error.message} />;
  if (!data || (data as any)[0] === ZERO)
    return (
      <Message
        title={`Mandate ${raw} doesn’t exist`}
        text="Check the number or create a mandate in the console."
      />
    );
  const [owner, paused, token, balance, policyHash, rules] = data as any;
  const symbol = tokenSymbol(token, net.tokens);
  return (
    <Shell>
      <header className="doc-head">
        <div>
          <h1 className="title">Mandate {id.toString()}</h1>
          <div className="doc-meta">
            <p className={`status${paused ? " is-paused" : ""}`}>
              {paused ? "Paused" : "Active"}
            </p>
            <p className="lead">
              Holds {fmtAmount(balance)} {symbol}. Owned by{" "}
              <a
                className="hex is-short"
                href={`${net.explorerUrl}/address/${owner}`}
                target="_blank"
                rel="noopener noreferrer"
                title={owner}
              >
                {shortHex(owner)}
              </a>
              .
            </p>
            <p>
              <Link href={pathOn(net, `/console?m=${id}`)}>Manage in the console</Link>
            </p>
          </div>
        </div>
        <figure className="seal-figure">
          <Seal hash={policyHash} size={184} />
          <figcaption>
            Decorative seal derived from the rules hash{" "}
            <span className="hex is-short">{shortHex(policyHash)}</span>. Separately
            managed limits and lists are not included in the hash.
          </figcaption>
        </figure>
      </header>
      <PendingChange id={id} current={rules} symbol={symbol}/>
      <section className="section">
        <div className="section-head">
          <h2 className="h2">The rules</h2>
        </div>
        {stateError && (
          <p className="error-text">
            Some controls could not be loaded: {stateError}
          </p>
        )}
        {stateLoading && (
          <p className="muted">Loading separately managed controls…</p>
        )}
        <Statute
          law={{
            rules,
            symbol,
            guardian: state?.guardian,
            heartbeatMaxSilence: state?.heartbeatMaxSilence,
            allowlist: state?.allowlist,
            denylist: state?.denylist,
            agentCaps: state?.agents,
            envelopes: state?.envelopes,
          }}
        />
        <p>Approvers: {stateError ? "unavailable" : !state ? "loading…" : state.approvers.length ? state.approvers.join(", ") : "none found in event history"}.</p>
        <p className="hint">
          List discovery depends on complete RPC event history from the
          configured deployment block.
        </p>
      </section>
      <section className="section">
        <div className="section-head">
          <h2 className="h2">Agents and budgets</h2>
        </div>
        <LimitsSummary mandateId={id} symbol={symbol} />
      </section>
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="h2">Check a payment</h2>
            <p className="section-note">
              Calls canSpend without sending a transaction; it does not check
              agent binding, agent caps or heartbeat. Results can change before
              a payment is submitted.
            </p>
          </div>
        </div>
        <PaymentCheck mandateId={id} symbol={symbol} />
      </section>
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="h2">Decisions</h2>
            <p className="section-note">
              Authorized attempts with receipts, subject to RPC log
              availability.
            </p>
          </div>
        </div>
        <ActivityFeed
          decisions={logs.decisions}
          loading={logs.loading}
          error={logs.error}
          symbol={symbol}
        />
      </section>
    </Shell>
  );
}
function PaymentCheck({
  mandateId,
  symbol,
}: {
  mandateId: bigint;
  symbol: string;
}) {
  const [amount, setAmount] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [category, setCategory] = useState("compute");
  let parsed: bigint | undefined;
  try {
    if (/^\d+(?:\.\d{1,6})?$/.test(amount)) parsed = parseUnits(amount, 6);
  } catch {}
  const valid =
    parsed !== undefined &&
    parsed > 0n &&
    parsed < 2n ** 256n &&
    isAddress(counterparty) &&
    !!category &&
    new TextEncoder().encode(category).length <= 32;
  const { data, isFetching, error } = useCanSpend(
    valid ? mandateId : undefined,
    valid ? parsed : undefined,
    valid ? (counterparty as `0x${string}`) : undefined,
    valid ? encodeCategory(category) : undefined,
  );
  const r = data as readonly [boolean, number] | undefined;
  const why = r && !r[0] ? reason(Number(r[1])) : undefined;
  return (
    <div className="panel-block">
      <div className="inline-form">
        <label className="field">
          <span className="field-label">Amount ({symbol})</span>
          <input
            className="input num"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
          />
        </label>
        <label className="field">
          <span className="field-label">To</span>
          <input
            className="input hex"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            placeholder="0x…"
          />
        </label>
        <label className="field">
          <span className="field-label">Category</span>
          <input
            className="input"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </label>
      </div>
      <div aria-live="polite">
        {!valid ? (
          <p className="small muted">
            Enter a positive amount (up to 6 decimals), a valid address and a category of up to 32 UTF-8 bytes.
          </p>
        ) : error ? (
          <p className="error-text">Couldn’t check: {error.message}</p>
        ) : isFetching || !r ? (
          <p className="muted">Asking the contract…</p>
        ) : r[0] ? (
          <p className="notice is-allow">
            <DecisionMark decision={0} /> Current mandate-level checks pass;
            agent-specific checks still apply.
          </p>
        ) : (
          <p className="notice is-refuse">
            <DecisionMark decision={1} />{" "}
            {why?.section ? (
              <>
                <a href={`#s${why.section}`}>Rule {why.section}</a>:{" "}
              </>
            ) : null}
            {why?.text}. <span className="code">{why?.code}</span>
          </p>
        )}
      </div>
    </div>
  );
}
