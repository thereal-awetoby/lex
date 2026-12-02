"use client";
import { useMemo, useState } from "react";
import { CLAUSES, fmtAmount, shortHex } from "@/lib/law";
import { EXAMPLE_RULES, policyHashOf, type FullRules } from "@/lib/policySeal";
import { useInView } from "@/hooks/useInView";
import { Seal } from "../Seal";

export function RuleSeal({
  mandateId,
  rules,
  policyHash,
  symbol,
}: {
  mandateId?: bigint;
  rules?: FullRules;
  policyHash?: `0x${string}`;
  symbol: string;
}) {
  const live = mandateId !== undefined && !!rules && !!policyHash;
  const base = live ? rules : EXAMPLE_RULES,
    id = live ? mandateId : 0n;
  const [perTxSet, setPerTx] = useState<bigint>(),
    [rollingSet, setRolling] = useState<bigint>(),
    [touched, setTouched] = useState(false);
  const { ref, inView } = useInView<HTMLElement>(0.3);
  const perTx = perTxSet ?? base.perTxCap,
    rolling = rollingSet ?? base.rollingWindowCap;
  const same = perTx === base.perTxCap && rolling === base.rollingWindowCap;
  const next = useMemo(
    () => ({ ...base, perTxCap: perTx, rollingWindowCap: rolling }),
    [base, perTx, rolling],
  );
  const hash = useMemo(
    () => (same && live ? policyHash : policyHashOf(id, next)),
    [same, live, policyHash, id, next],
  );
  const changes = CLAUSES.flatMap((c) => {
    const from = c.text({ rules: base, symbol }),
      to = c.text({ rules: next, symbol });
    return from === to ? [] : [{ ...c, from, to }];
  });
  // Scale sliders using bigint, avoiding precision loss for real uint256 rules.
  const max = (v: bigint, min: bigint) => (v > min ? v : min);
  const perMax = max(base.perTxCap, base.absoluteCeiling || 5_000_000n);
  const rollMax = max(base.rollingWindowCap, 10_000_000n);
  const slider = (v: bigint, maximum: bigint) => Number((v * 100n) / maximum);
  const label = (v: bigint) =>
    v === 0n ? "No limit" : `${fmtAmount(v)} ${symbol}`;
  return (
    <section className="section rule-seal" aria-labelledby="rule-seal-title">
      <div className="rs-copy">
        <h2 className="h2" id="rule-seal-title">
          Change a rule and the seal changes
        </h2>
        <p className="section-note">
          The seal is drawn from the mandate ID and rules tuple. Try it with{" "}
          {live ? `mandate ${id}’s rules` : "these example rules"}. Nothing is
          sent anywhere.
        </p>
        <p className="small muted">
          Other controls, including agents, lists, envelopes and heartbeat
          policies, are managed separately and are not included in this hash.
        </p>
      </div>
      <div className="rs-controls">
        <div className="rs-control">
          <label htmlFor="rs-per-tx">
            <span className="clause-n">Rule 1</span> Per payment
          </label>
          <input
            id="rs-per-tx"
            type="range"
            min="0"
            max="100"
            value={slider(perTx, perMax)}
            aria-valuetext={label(perTx)}
            onChange={(e) => {
              setPerTx((perMax * BigInt(e.target.value)) / 100n);
              setTouched(true);
            }}
          />
          <output htmlFor="rs-per-tx" className="num">
            {label(perTx)}
          </output>
        </div>
        <div className="rs-control">
          <label htmlFor="rs-rolling">
            <span className="clause-n">Rule 2</span> Window cap
          </label>
          <input
            id="rs-rolling"
            type="range"
            min="0"
            max="100"
            value={slider(rolling, rollMax)}
            aria-valuetext={label(rolling)}
            onChange={(e) => {
              setRolling((rollMax * BigInt(e.target.value)) / 100n);
              setTouched(true);
            }}
          />
          <output htmlFor="rs-rolling" className="num">
            {label(rolling)}
          </output>
        </div>
      </div>
      <div className="rs-diff" aria-live="polite">
        {!same ? (
          <>
            <ol className="rs-changes">
              {changes.map((c) => (
                <li className="rs-change" key={c.n}>
                  <span className="clause-n">Rule {c.n}</span>
                  <div>
                    <p className="clause-title">{c.title}</p>
                    <del className="rs-from">{c.from}</del>
                    <ins className="rs-to">{c.to}</ins>
                  </div>
                </li>
              ))}
            </ol>
            <button
              className="btn btn-quiet"
              onClick={() => {
                setPerTx(undefined);
                setRolling(undefined);
              }}
            >
              Put the rules back
            </button>
          </>
        ) : touched ? (
          <p className="rs-back">
            Back to {live ? "the rules in force" : "the example rules"}, and
            back to their seal.
          </p>
        ) : null}
        <p className="small muted">
          An owner can set a timelock for rule changes. When a delay applies,
          the owner must execute the queued change after it expires.
        </p>
      </div>
      <figure ref={ref} className="rs-seal">
        <div className="rs-seal-art">
          {inView && hash ? (
            <Seal hash={hash} size={260} animate={!touched} />
          ) : (
            <span className="rs-seal-empty" />
          )}
        </div>
        <figcaption>
          <p>
            {same
              ? live
                ? "The seal of the current rules"
                : "The example seal"
              : "The seal these rules would have"}
          </p>
          {hash && (
            <p className="hex muted" title={hash}>
              {shortHex(hash)}
            </p>
          )}
        </figcaption>
      </figure>
    </section>
  );
}
