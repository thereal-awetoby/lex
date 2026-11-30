"use client";

import { useState } from "react";
import { useAccount, usePublicClient, useSignTypedData } from "wagmi";
import { isAddress, isHex, parseEventLogs, parseUnits } from "viem";
import { MANDATE_ABI, REASON_CODES, SPEND_INTENT_TYPES, encodeCategory, relaySpendIntent } from "@lex/sdk";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import { useActiveNetwork } from "@/hooks/useActiveNetwork";

const ZERO = `0x${"00".repeat(32)}` as const;

/** The connected bound agent signs; the server pays gas for an allowed intent. */
export function RelayPayment({mandateId}: {mandateId: bigint}) {
  const net = useNetwork();
  const isActive = useActiveNetwork();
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
      if (!isActive()) return;
      const signature = await signTypedDataAsync({account: address, domain: {name: "LexMandate", version: "1", chainId: net.chainId, verifyingContract: net.mandate}, types: SPEND_INTENT_TYPES, primaryType: "SpendIntent", message: intent});
      if (!isActive()) return;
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

  return <section className="space-y-3 text-sm">
    <p>Sign a spend intent with a bound agent wallet. The app relayer pays gas if enabled; state may change after preflight.</p>
    <div className="grid gap-2"><input value={counterparty} onChange={e => setCounterparty(e.target.value)} placeholder="Recipient (0x...)" className="px-3 py-2 border rounded font-mono" />
      <input value={amount} onChange={e => setAmount(e.target.value)} placeholder="Amount (6-decimal token)" className="px-3 py-2 border rounded" />
      <input value={category} onChange={e => setCategory(e.target.value)} placeholder="Category" className="px-3 py-2 border rounded" /></div>
    <button type="button" disabled={busy || !address} onClick={() => void submit()} className="px-4 py-2 bg-black text-white rounded disabled:opacity-50">{busy ? "Signing / confirming..." : "Sign and relay payment"}</button>
    {!address && <p className="text-gray-500">Connect an agent wallet to sign.</p>}
    {message && <p role="status">{message}</p>}
    {receiptId !== undefined && <a className="underline block" href={pathOn(net, `/r/${receiptId}`)}>View receipt #{receiptId.toString()}</a>}
    {txHash && <a className="underline block break-all" href={`${net.explorerUrl}/tx/${txHash}`} target="_blank" rel="noopener noreferrer">View transaction {txHash}</a>}
  </section>;
}
