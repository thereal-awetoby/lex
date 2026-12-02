"use client";

import { useState } from "react";
import { useAccount, usePublicClient, useSignTypedData } from "wagmi";
import { isAddress, isHex, parseEventLogs, parseUnits } from "viem";
import { MANDATE_ABI, REASON_CODES, SPEND_INTENT_TYPES, encodeCategory, relaySpendIntent } from "@lex/sdk";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import { useActiveNetwork } from "@/hooks/useActiveNetwork";
import { useWalletScope } from "@/hooks/useWalletScope";

const ZERO = `0x${"00".repeat(32)}` as const;

/** The connected bound agent signs; the server pays gas for an allowed intent. */
export function RelayPayment({mandateId, symbol="tokens"}: {mandateId: bigint; symbol?: string}) {
  const net = useNetwork();
  const isActive = useActiveNetwork();
  const isSameWallet = useWalletScope();
  const {address, chainId} = useAccount();
  const client = usePublicClient({chainId: net.chainId});
  const {signTypedDataAsync} = useSignTypedData();
  const [counterparty, setCounterparty] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("compute");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [txHash, setTxHash] = useState<`0x${string}`>();
  const [receiptId, setReceiptId] = useState<bigint>();

  const submit = async () => {
    setMessage(""); setTxHash(undefined); setReceiptId(undefined);
    if (!address || !client) { setMessage("Connect the bound agent wallet first."); return; }
    if (chainId !== net.chainId) { setMessage("Switch your wallet to the app network first."); return; }
    if (!isAddress(counterparty) || !/^\d+(?:\.\d{1,6})?$/.test(amount) || !category || new TextEncoder().encode(category).length > 32) {
      setMessage("Enter a valid recipient, positive amount with at most 6 decimals, and category (up to 32 UTF-8 bytes)."); return;
    }
    let sent = false;
    setBusy(true);
    try {
      const value = parseUnits(amount, 6);
      if (value <= 0n) throw new Error("Amount must be greater than zero.");
      if (await client.getChainId() !== net.chainId) throw new Error("RPC chain does not match the app network.");
      const [nonce, block] = await Promise.all([
        client.readContract({address: net.mandate, abi: MANDATE_ABI, functionName: "intentNonces", args: [address]}),
        client.getBlock(),
      ]);
      const intent = {mandateId, amount: value, counterparty, category: encodeCategory(category), ref: ZERO, hspOrderId: ZERO, nonce, deadline: block.timestamp + 600n};
      if (!isActive() || !isSameWallet()) throw new Error("The view or wallet changed; no relayer request was submitted. Review and try again.");
      const signature = await signTypedDataAsync({account: address, domain: {name: "LexMandate", version: "1", chainId: net.chainId, verifyingContract: net.mandate}, types: SPEND_INTENT_TYPES, primaryType: "SpendIntent", message: intent});
      if (!isActive() || !isSameWallet()) throw new Error("The view or wallet changed; no relayer request was submitted. Review and try again.");
      sent = true;
      const result = await relaySpendIntent(pathOn(net, "/api/relay"), intent, signature);
      if (result.txHash && isHex(result.txHash) && result.txHash.length === 66) setTxHash(result.txHash);
      if (!result.relayed) {
        setMessage(`Relayer reports not submitted: ${result.reason || result.error || "intent declined"}. If the outcome is uncertain, check the chain before retrying.`); return;
      }
      if (!result.txHash || !isHex(result.txHash) || result.txHash.length !== 66 || result.receiptId === undefined) {
        setMessage(`Submitted or pending, but no decision was verified. ${result.error || "Check the transaction before retrying."}`); return;
      }
      const [transaction, digest, receipt] = await Promise.all([
        client.getTransactionReceipt({hash: result.txHash}),
        client.readContract({address: net.mandate, abi: MANDATE_ABI, functionName: "hashSpendIntent", args: [intent]}),
        client.readContract({address: net.mandate, abi: MANDATE_ABI, functionName: "getReceipt", args: [result.receiptId]}),
      ]);
      const events = parseEventLogs({abi: MANDATE_ABI, eventName: "SpendIntentExecuted", logs: transaction.logs.filter(log => log.address.toLowerCase() === net.mandate.toLowerCase())});
      const matched = events.some(e => e.args.receiptId === result.receiptId && e.args.digest === digest && e.args.agent?.toLowerCase() === address.toLowerCase());
      if (transaction.status !== "success" || !matched || receipt.receiptId !== result.receiptId || receipt.mandateId !== mandateId || receipt.agent.toLowerCase() !== address.toLowerCase() || receipt.amount !== intent.amount || receipt.counterparty.toLowerCase() !== intent.counterparty.toLowerCase() || receipt.category !== intent.category || receipt.ref !== intent.ref || receipt.hspOrderId !== intent.hspOrderId) {
        throw new Error("Transaction and receipt do not match the signed intent.");
      }
      setReceiptId(receipt.receiptId);
      const decision = ["ALLOW", "REFUSE", "EXCEPTION"][Number(receipt.decision)] || "UNKNOWN";
      const reason = REASON_CODES[Number(receipt.reasonCode)] || `CODE_${receipt.reasonCode}`;
      setMessage(`Verified on-chain decision: ${decision} / ${reason}${decision === "ALLOW" ? " — payment allowed." : " — not an allowed payment."}`);
    } catch (e: any) {
      const detail = e?.shortMessage || e?.message || "Unknown error";
      setMessage(sent ? `Could not verify the outcome: ${detail}. The relayer may have submitted the intent; check the chain before retrying.` : detail);
    } finally { setBusy(false); }
  };

  return <section className="panel-block"><h2 className="h2">Pay through the relayer</h2><p className="hint">A bound agent signs the payment; the configured relayer submits it and pays gas. State can change after preflight.</p><div className="field-grid"><div className="field"><label className="field-label" htmlFor="relay-to">Recipient</label><input id="relay-to" className="input hex-input" value={counterparty} onChange={e=>setCounterparty(e.target.value)} placeholder="0x…" autoComplete="off"/></div><div className="field"><label className="field-label" htmlFor="relay-amount">Amount</label><span className="unit-field"><input id="relay-amount" className="input" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/><span className="unit" aria-hidden="true">{symbol}</span></span></div><div className="field"><label className="field-label" htmlFor="relay-category">Category</label><input id="relay-category" className="input" value={category} onChange={e=>setCategory(e.target.value)}/><p className="hint">Up to 32 UTF-8 bytes.</p></div></div><div className="actions"><button type="button" className="btn btn-sm" disabled={busy||!address} onClick={()=>void submit()}>{busy?"Signing and confirming…":"Sign and send"}</button></div>{!address && <p className="muted">Connect a bound agent wallet to sign.</p>}{message&&<p className="notice" role="status">{message}</p>}{receiptId!==undefined&&<a href={pathOn(net,`/r/${receiptId}`)}>Open receipt {receiptId.toString()}</a>}{txHash&&<a className="hex" href={`${net.explorerUrl}/tx/${txHash}`} target="_blank" rel="noopener noreferrer">Transaction {txHash}</a>}</section>;
}
