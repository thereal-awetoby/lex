"use client";

import { useRef, useState } from "react";
import { useAccount, usePublicClient, useReadContract, useWaitForTransactionReceipt } from "wagmi";
import Link from "next/link";
import { isAddress, parseEventLogs } from "viem";
import { RULE_FIELDS, parseDraft } from "@/lib/ruleDraft";
import { DECIMALS_ABI, verifyExtraToken } from "@/lib/extraToken";
import { tokenSymbol as symbolForToken } from "@/lib/law";
import { MANDATE_ABI } from "@lex/sdk";
import { Statute } from "./Statute";
import { useMandateWrite } from "@/hooks/useMandate";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import { useActiveNetwork } from "@/hooks/useActiveNetwork";

export function CreateMandate({onCreated}: {onCreated?: (id: bigint) => void}) {
  const net = useNetwork();
  const isActive = useActiveNetwork();
  const { address } = useAccount();
  const client = usePublicClient({chainId: net.chainId});
  const [checkingToken, setCheckingToken] = useState(false);
  const { writeContract, mandateAddress, mandateAbi, isPending, isConfirming, isSuccess, hash, error } =
    useMandateWrite();

  const {data: receipt} = useWaitForTransactionReceipt({hash, chainId: net.chainId});
  const createdId = receipt?.status === "success" ? parseEventLogs({abi: MANDATE_ABI, eventName: "MandateCreated", logs: receipt.logs.filter(l => l.address.toLowerCase() === mandateAddress.toLowerCase())})[0]?.args.mandateId : undefined;
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    perTxCap: "1",
    rollingWindowCap: "5",
    rollingWindowDuration: "86400",
    preferredRail: "0",
    perCounterpartyCap: "0",
    perCategoryCap: "0",
    cooldownSeconds: "0",
    absoluteCeiling: "2",
    activeWindowStart: "0",
    activeWindowEnd: "0",
    timelockForRuleChange: "0",
    minCounterpartyTier: "0",
    exceptionMode: "0", // HARD_LAW
    token: net.tokens.EXTRA?.address ?? net.tokens.USDT,
    agent: "",
    allowlist: "",
    denylist: "",
    approvers: "",
    exceptionApprovalThreshold: "1",
    exceptionTimeDelay: "0",
  });

  const currentForm = useRef(form);
  currentForm.current = form;
  const currentAddress = useRef(address);
  currentAddress.current = address;
  const tokenSymbol = symbolForToken(form.token, net.tokens);
  const isExtra = !!net.tokens.EXTRA && form.token.toLowerCase() === net.tokens.EXTRA.address.toLowerCase();
  const decimals = useReadContract({address: net.tokens.EXTRA?.address, abi: DECIMALS_ABI, chainId: net.chainId, functionName: "decimals", query: {enabled:isExtra, retry:false}});
  const extraReady = !isExtra || (!decimals.isError && decimals.data === 6);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address || checkingToken || isPending || isConfirming) return;

    setFormError("");
    try {
    const parsed = parseDraft({...form, exceptionApprovalThreshold: form.exceptionMode === "1" ? form.exceptionApprovalThreshold : "0", exceptionTimeDelay: form.exceptionMode === "1" ? form.exceptionTimeDelay : "0"});
    if (!parsed.rules) throw new Error(parsed.errors.join(" "));
    if (BigInt(form.activeWindowStart) > 86399n || BigInt(form.activeWindowEnd) > 86399n) throw new Error("Active window times must be between 0 and 86399 seconds after midnight UTC.");
    const rules = parsed.rules as any;

    const agents = form.agent.trim() ? [form.agent.trim() as `0x${string}`] : [];
    const allowlistAddrs = form.allowlist
      ? form.allowlist.split(",").map((a) => a.trim() as `0x${string}`)
      : [];
    const approverAddrs =
      form.exceptionMode === "1" && form.approvers
        ? form.approvers.split(",").map((a) => a.trim() as `0x${string}`).filter(Boolean)
        : [];
    const denylistAddrs = form.denylist
      ? form.denylist.split(",").map((a) => a.trim() as `0x${string}`)
      : [];

    if ([...agents, ...allowlistAddrs, ...denylistAddrs, ...approverAddrs].some(a => !isAddress(a))) throw new Error("Enter valid addresses separated by commas.");
    if (new Set(approverAddrs.map(a=>a.toLowerCase())).size !== approverAddrs.length) throw new Error("Approvers must be unique.");
    if (isExtra) {
      if (!client || !extraReady) throw new Error("Cannot verify that the configured token has 6 decimals. Check the selected chain and retry.");
      setCheckingToken(true);
      await verifyExtraToken({expectedChain: net.chainId, getChainId: () => client.getChainId(), readDecimals: () => client.readContract({address: form.token, abi: DECIMALS_ABI, functionName: "decimals"})});
      if (currentForm.current !== form || currentAddress.current !== address) throw new Error("The form or connected account changed while checking the token. Review and submit again.");
    }
    if (!isActive()) return;
    writeContract({ chainId: net.chainId,
      address: mandateAddress,
      abi: mandateAbi,
      functionName: "createMandate",
      args: [rules, form.token as `0x${string}`, agents, allowlistAddrs, denylistAddrs, approverAddrs],
    });
    } catch (e: any) { setFormError(e?.shortMessage || e?.message || "Invalid input"); }
    finally { setCheckingToken(false); }
  };

  const parsedDraft = parseDraft({...form, exceptionApprovalThreshold: form.exceptionMode === "1" ? form.exceptionApprovalThreshold : "0", exceptionTimeDelay: form.exceptionMode === "1" ? form.exceptionTimeDelay : "0"});
  const draftList = (v: string) => v.split(",").map(s=>s.trim()).filter(a => isAddress(a)) as `0x${string}`[];
  const allow = draftList(form.allowlist);
  const draft = parsedDraft.rules && BigInt(form.activeWindowStart) <= 86399n && BigInt(form.activeWindowEnd) <= 86399n ? {symbol: tokenSymbol, rules: parsedDraft.rules as any, allowlist:{enabled:allow.length>0,addresses:allow}, denylist:draftList(form.denylist), agentCaps:[], envelopes:[], heartbeatMaxSilence:0n} : undefined;

  return (
    <div className="create-layout"><form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
      <h2 className="text-lg font-medium">Create Mandate</h2>

      <div className="rule-fields">
        {RULE_FIELDS.filter(([key]) => form.exceptionMode === "1" || (key !== "exceptionApprovalThreshold" && key !== "exceptionTimeDelay")).map(([key,label,kind]) => <label className="field" key={key}><span className="field-label">{label}</span><input className="input" inputMode={kind === "amount" ? "decimal" : "numeric"} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
      </div>
      {form.exceptionMode === "1" && <label className="block"><span className="text-sm text-gray-500">Approvers (comma-separated; owner can also approve)</span><input className="input" value={form.approvers} onChange={e=>setForm({...form,approvers:e.target.value})} placeholder="0x..., 0x..." /></label>}

      <label className="block">
        <span className="text-sm text-gray-500">Token</span>
        <select
          value={form.token}
          onChange={(e) => setForm({ ...form, token: e.target.value as `0x${string}` })}
          className="w-full mt-1 px-3 py-2 border rounded"
        >
          {net.tokens.EXTRA && <option value={net.tokens.EXTRA.address}>{net.tokens.EXTRA.symbol} (configured token)</option>}
          <option value={net.tokens.USDT}>USDT</option>
          <option value={net.tokens.USDC_E}>USDC.e</option>
        </select>
      </label>
      {net.extraTokenError && <p className="error-text">Extra token configuration: {net.extraTokenError}</p>}
      {isExtra && net.tokens.EXTRA && <div className="hint"><p>Configured token on chain {net.chainId}: <span className="hex">{net.tokens.EXTRA.address}</span>. The label is supplied by the app operator, not verified; confirm the address and token behavior before funding.</p><p>{decimals.isError ? "Could not read token decimals. " : decimals.data === undefined ? "Checking token decimals… " : decimals.data === 6 ? "Token reports 6 decimals. " : `Token reports ${decimals.data} decimals; 6 required. `}{(decimals.isError || decimals.data !== 6) && <button type="button" className="underline" onClick={()=>void decimals.refetch()}>Retry</button>}</p></div>}

      <label className="block">
        <span className="text-sm text-gray-500">Agent address</span>
        <input
          type="text"
          value={form.agent}
          onChange={(e) => setForm({ ...form, agent: e.target.value })}
          placeholder="0x..."
          className="w-full mt-1 px-3 py-2 border rounded font-mono text-sm"
        />
      </label>

      <label className="block">
        <span className="text-sm text-gray-500">Allowlist (comma-separated)</span>
        <input
          type="text"
          value={form.allowlist}
          onChange={(e) => setForm({ ...form, allowlist: e.target.value })}
          placeholder="0x..., 0x..."
          className="w-full mt-1 px-3 py-2 border rounded font-mono text-sm"
        />
      </label>

      <label className="block">
        <span className="text-sm text-gray-500">Denylist (comma-separated)</span>
        <input
          type="text"
          value={form.denylist}
          onChange={(e) => setForm({ ...form, denylist: e.target.value })}
          placeholder="0x..."
          className="w-full mt-1 px-3 py-2 border rounded font-mono text-sm"
        />
      </label>

      <button
        type="submit"
        disabled={isPending || isConfirming || checkingToken || !address || !extraReady}
        className="px-4 py-2 bg-black text-white rounded hover:bg-gray-800 disabled:opacity-50"
      >
        {checkingToken ? "Checking token..." : isPending ? "Confirm in wallet..." : isConfirming ? "Confirming..." : "Create Mandate"}
      </button>

      {(formError || error) && <p className="error-text" role="alert">{formError || (error as any)?.shortMessage || error?.message}</p>}
      {isSuccess && hash && (
        <p className="text-sm text-green-600">
          Created{createdId !== undefined && <> mandate #{createdId.toString()}. {onCreated && <button type="button" className="underline" onClick={() => onCreated(createdId)}>Fund mandate</button>} · <Link href={pathOn(net, `/m/${createdId}`)} className="underline">Public page</Link></>}. {" "}
          <a
            href={`${net.explorerUrl}/tx/${hash}`}
            target="_blank"
            rel="noopener"
            className="underline"
          >
            View tx
          </a>
        </p>
      )}
    </form><aside className="draft" aria-label="How the mandate will read"><h2 className="h3">How the mandate will read</h2><p className="hint">Preview only; validate all fields before creating.</p>{draft ? <Statute law={draft} compact /> : <p className="error-text">Complete valid rule values to preview.</p>}</aside></div>
  );
}
