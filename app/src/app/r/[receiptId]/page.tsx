"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { usePublicClient, useReadContract } from "wagmi";
import { formatUnits, hexToString, parseAbiItem, parseEventLogs } from "viem";
import { MANDATE_ABI } from "@lex/sdk";
import { useMandateRead, useReceipt } from "@/hooks/useMandate";
import { Shell } from "@/components/Shell";
import { Message } from "@/components/Message";
import { Seal } from "@/components/Seal";
import {
  VERDICT,
  decisionKind,
  reason,
  shortHex,
  tokenSymbol,
} from "@/lib/law";
import {pathOn} from "@/config/contracts";
import {useNetwork} from "@/hooks/useNetwork";
import {formatChainTime} from "@/lib/chainTime";

const ZERO32 =
  "0x0000000000000000000000000000000000000000000000000000000000000000";

const SPEND_DECISION = parseAbiItem(
  "event SpendDecision(uint256 indexed mandateId, uint256 indexed receiptId, uint8 decision, uint16 reasonCode, uint256 amount, address counterparty, bytes32 category)",
);

export default function ReceiptPage() {
  const net = useNetwork();
  const params = useParams();
  const raw = params.receiptId as string | undefined;
  const receiptId =
    raw &&
    /^\d{1,78}$/.test(raw) &&
    BigInt(raw) > 0n &&
    BigInt(raw) < 2n ** 256n
      ? BigInt(raw)
      : undefined;
  const { data, isLoading, error } = useReceipt(receiptId);
  const client = usePublicClient({ chainId: net.chainId });
  const [txHash, setTxHash] = useState<`0x${string}`>();
  const [txLookup, setTxLookup] = useState<"loading" | "found" | "missing" | "error">("loading");

  // The receipt struct has no tx hash; find the transaction from the indexed event
  useEffect(() => {
    let active = true;
    setTxHash(undefined);
    setTxLookup("loading");
    if (!client || receiptId === undefined || !net.mandate) return;
    client
      .getLogs({
        address: net.mandate,
        event: SPEND_DECISION,
        args: { receiptId },
        fromBlock: net.deployBlock,
      })
      .then((logs) => {
        if (active) {
          const hash = logs[0]?.transactionHash ?? undefined;
          setTxHash(hash);
          setTxLookup(hash ? "found" : "missing");
        }
      })
      .catch(() => { if (active) setTxLookup("error"); });
    return () => {
      active = false;
    };
  }, [client, receiptId, net.mandate, net.deployBlock]);

  const [relayer, setRelayer] = useState<`0x${string}`>();
  useEffect(() => {
    let active = true;
    setRelayer(undefined);
    if (client && txHash && receiptId !== undefined) {
      client
        .getTransactionReceipt({ hash: txHash })
        .then((tx) => {
          const logs = tx.logs.filter(
            (l) => l.address.toLowerCase() === net.mandate.toLowerCase(),
          );
          const events = parseEventLogs({
            abi: MANDATE_ABI,
            logs,
            eventName: "SpendIntentExecuted",
          });
          const matching = events.find((e) => e.args.receiptId === receiptId);
          if (active) setRelayer(matching?.args.relayer);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [client, txHash, receiptId, net.mandate]);

  const escrowRef = (data as any)?.txRef as `0x${string}` | undefined;
  const escrowId = escrowRef && escrowRef !== ZERO32 ? BigInt(escrowRef) : undefined;
  const escrow = useReadContract({chainId:net.chainId,address:net.mandate,abi:MANDATE_ABI,functionName:"getEscrow",args:escrowId !== undefined ? [escrowId] : undefined,query:{enabled:!!net.mandate && escrowId !== undefined,refetchInterval:15000}});
  const receiptMandateId = (data as any)?.mandateId as bigint | undefined;
  const { data: mandate } = useMandateRead(receiptMandateId);
  if (!net.mandate) return <Message title={`${net.label} is not configured`} text="No Mandate contract is configured on this network." />;
  if (receiptId === undefined)
    return (
      <Message
        title="That isn’t a receipt number"
        text="Receipt numbers are positive whole numbers."
      />
    );
  if (isLoading)
    return (
      <Message
        title={`Receipt ${raw}`}
        text="Reading it from the chain…"
        back={false}
      />
    );
  if (error)
    return <Message title="Couldn’t read the receipt" text={error.message} />;
  const r = data as any;
  if (!r || r.receiptId === 0n)
    return (
      <Message
        title={`Receipt ${raw} doesn’t exist`}
        text="Check the number."
      />
    );
  const kind = decisionKind(r.decision),
    why = reason(Number(r.reasonCode)),
    symbol = tokenSymbol(r.token, net.tokens);
  const isEscrow = r.txRef !== ZERO32;
  const currentPolicy = (mandate as any)?.[4] as string | undefined;
  return (
    <Shell>
      <header className="doc-head">
        <div>
          <p className="doc-kicker">Receipt {r.receiptId.toString()}</p>
          <h1 className={`verdict is-${kind}`}>{VERDICT[kind]}</h1>
          {kind === "refuse" && (
            <p className="cite">
              {why.section ? (
                <>
                  <Link href={pathOn(net, `/m/${r.mandateId}#s${why.section}`)}>
                    Rule {why.section}
                  </Link>
                  :{" "}
                </>
              ) : null}
              {why.text}. <span className="code">{why.code}</span>
            </p>
          )}
          {kind === "allow" && (
            <p className="cite">
              The contract allowed this attempt under its checks at execution.
            </p>
          )}
          {kind === "exception" && (
            <p className="cite">
              Paid under exception {r.exceptionId.toString()}.
            </p>
          )}
          <p className="amount-line">
            {kind === "refuse"
              ? "Requested"
              : isEscrow
                ? "Escrow lock amount"
                : kind === "exception" || kind === "allow"
                  ? "Paid"
                  : "Amount"}
            :{" "}
            <strong>
              {formatUnits(r.amount, 6)} {symbol}
            </strong>{" "}
            to <span className="hex">{r.counterparty}</span> from{" "}
            <Link href={pathOn(net, `/m/${r.mandateId}`)}>
              mandate {r.mandateId.toString()}
            </Link>
            .
          </p>
          {isEscrow && <p className="small muted">Current escrow status: {escrow.isLoading ? "loading…" : escrow.error || !escrow.data || escrow.data.escrowId !== escrowId || escrow.data.mandateId !== r.mandateId ? "unavailable" : (["locked", "attested, awaiting release", "released", "refunded"] as const)[escrow.data.state] ?? "unknown"}. This receipt records the original lock decision.</p>}
          {kind === "refuse" && (
            <p className="small muted">
              No payment was made by this refused attempt. The linked section
              describes the current mandate and may have changed.
            </p>
          )}
        </div>
        <figure className="seal-figure">
          <Seal hash={r.policyHash} size={196} animate />
          <figcaption>
            Decorative seal derived from receipt rules hash{" "}
            <span className="hex is-short">{shortHex(r.policyHash)}</span>.{" "}
            {currentPolicy === undefined
              ? "Current rules hash unavailable."
              : currentPolicy.toLowerCase() === r.policyHash.toLowerCase()
                ? "The current rules hash matches."
                : "The current rules hash differs."}{" "}
            Lists and other separately managed controls are not included.
          </figcaption>
        </figure>
      </header>
      <section className="section">
        <div className="section-head">
          <h2 className="h2">Details</h2>
        </div>
        <dl className="details">
          <dt>Agent</dt>
          <dd className="hex">{r.agent}</dd>
          <dt>Counterparty</dt>
          <dd className="hex">{r.counterparty}</dd>
          <dt>Amount</dt>
          <dd>
            {formatUnits(r.amount, 6)} {symbol}{" "}
            <span className="hex muted">{r.token}</span>
          </dd>
          <dt>Category</dt>
          <dd>{categoryLabel(r.category)}</dd>
          {r.ref !== ZERO32 && (
            <>
              <dt>Reference</dt>
              <dd className="hex">{r.ref}</dd>
            </>
          )}
          {r.exceptionId > 0n && (
            <>
              <dt>Exception</dt>
              <dd>{r.exceptionId.toString()}</dd>
            </>
          )}
          {r.hspOrderId !== ZERO32 && (
            <>
              <dt>HSP order (payment request id hash)</dt>
              <dd className="hex">{r.hspOrderId}</dd>
            </>
          )}
          {isEscrow && (
            <>
              <dt>Escrow</dt>
              <dd>{BigInt(r.txRef).toString()}</dd>
            </>
          )}
          <dt>Time</dt>
          <dd>{formatChainTime(r.timestamp)}</dd>
          {relayer && (
            <>
              <dt>Submitted by relayer</dt>
              <dd className="hex">{relayer}</dd>
            </>
          )}
          <dt>Rules hash</dt>
          <dd className="hex">{r.policyHash}</dd>
          <dt>Transaction</dt>
          <dd>
            {txHash ? (
              <a
                className="hex"
                href={`${net.explorerUrl}/tx/${txHash}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {txHash}
              </a>
            ) : (
              <span className="muted">{txLookup === "loading" ? "Looking for the transaction…" : txLookup === "error" ? "Transaction lookup unavailable; the RPC log request failed." : "Not found in available logs."}</span>
            )}
          </dd>
        </dl>
        <p className="small muted mt-4">
          Read from the Mandate contract using getReceipt(
          {r.receiptId.toString()}).
        </p>
      </section>
    </Shell>
  );
}

function categoryLabel(hex: `0x${string}`): string {
  try {
    const s = hexToString(hex, { size: 32 }).replace(/\0+$/, "");
    return s && /^[\x20-\x7e]+$/.test(s) ? s : hex;
  } catch {
    return hex;
  }
}
