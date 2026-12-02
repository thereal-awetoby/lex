"use client";

import { useRef, useState } from "react";
import { useAccount, usePublicClient, useReadContract, useWaitForTransactionReceipt } from "wagmi";
import Link from "next/link";
import { isAddress, parseEventLogs } from "viem";
import { parseDraft } from "@/lib/ruleDraft";
import { RuleInputs } from "./RuleInputs";
import { DECIMALS_ABI, verifyExtraToken } from "@/lib/extraToken";
import { tokenSymbol as symbolForToken } from "@/lib/law";
import { MANDATE_ABI } from "@lex/sdk";
import { Statute } from "./Statute";
import { useMandateWrite } from "@/hooks/useMandate";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import { useActiveNetwork } from "@/hooks/useActiveNetwork";
import { useWalletScope } from "@/hooks/useWalletScope";

export function CreateMandate({onCreated}: {onCreated?: (id: bigint) => void}) {
  const net = useNetwork();
  const isActive = useActiveNetwork();
  const isSameWallet = useWalletScope();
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
    token: net.tokens.EXTRA?.address ?? net.tokens.USDT ?? "",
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
  const tokenConfigured = [net.tokens.EXTRA?.address, net.tokens.USDT, net.tokens.USDC_E].some(token => token && token.toLowerCase() === form.token.toLowerCase());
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
    if (!tokenConfigured) throw new Error("Select a configured token for this network.");
    if (isExtra) {
      if (!client || !extraReady) throw new Error("Cannot verify that the configured token has 6 decimals. Check the selected chain and retry.");
      setCheckingToken(true);
      await verifyExtraToken({expectedChain: net.chainId, getChainId: () => client.getChainId(), readDecimals: () => client.readContract({address: form.token as `0x${string}`, abi: DECIMALS_ABI, functionName: "decimals"})});
      if (currentForm.current !== form || currentAddress.current !== address || !isSameWallet()) throw new Error("The form or connected account changed while checking the token. Review and submit again.");
    }
    if (!isActive()) throw new Error("The view changed while checking the token. Review and submit again.");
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

  const set = (key: string, value: string) => setForm(f => ({...f, [key]: value}));
  const busy = checkingToken || isPending || isConfirming;
  return <div className="create-layout"><form onSubmit={handleSubmit} className="console-form">
    <div className="create-form-head" id="new-mandate-form"><h2 className="h2">New mandate</h2><a className="preview-link" href="#mandate-preview">View rule preview <span aria-hidden="true">↓</span></a></div>
    {!address && <p className="notice">Connect a wallet to create a mandate. That wallet becomes its owner.</p>}
    <RuleInputs draft={form} set={set} symbol={tokenSymbol} idPrefix="new" governedExtra={<div className="field"><label className="field-label" htmlFor="new-approvers">Approvers</label><input id="new-approvers" className="input hex-input" value={form.approvers} onChange={e=>set("approvers",e.target.value)} placeholder="0x…, 0x…" autoComplete="off"/><p className="hint">The owner and approvers can approve or reject requests. Separate addresses with commas.</p></div>}/>
    <fieldset className="form-section"><legend className="h3">Agent and lists</legend>
      <div className="field"><label className="field-label" htmlFor="new-agent">Agent address</label><input id="new-agent" className="input hex-input" value={form.agent} onChange={e=>set("agent",e.target.value)} placeholder="0x…" autoComplete="off"/><p className="hint">You can bind more agents later.</p></div>
      <div className="field-grid"><div className="field"><label className="field-label" htmlFor="new-allowlist">Rule 9 Allowlist</label><input id="new-allowlist" className="input hex-input" value={form.allowlist} onChange={e=>set("allowlist",e.target.value)} placeholder="0x…, 0x…"/><p className="hint">When enabled, agents can pay only listed addresses.</p></div><div className="field"><label className="field-label" htmlFor="new-denylist">Rule 10 Denylist</label><input id="new-denylist" className="input hex-input" value={form.denylist} onChange={e=>set("denylist",e.target.value)} placeholder="0x…, 0x…"/><p className="hint">Separate addresses with commas.</p></div></div>
    </fieldset>
    <fieldset className="form-section"><legend className="h3">Token</legend><div className="field"><label className="field-label" htmlFor="new-token">The mandate holds and pays in</label><select id="new-token" className="select" value={form.token} onChange={e=>set("token",e.target.value)}>{net.tokens.EXTRA && <option value={net.tokens.EXTRA.address}>{net.tokens.EXTRA.symbol} (configured token)</option>}{net.tokens.USDT && <option value={net.tokens.USDT}>USDT</option>}{net.tokens.USDC_E && <option value={net.tokens.USDC_E}>USDC.e</option>}</select></div>
      {net.extraTokenError && <p className="error-text">Extra token configuration: {net.extraTokenError}</p>}
      {isExtra && net.tokens.EXTRA && <div className="hint"><p>Configured token on chain {net.chainId}: <span className="hex">{net.tokens.EXTRA.address}</span>. The label is supplied by the app operator, not verified; confirm the address and token behavior before funding.</p><p>{decimals.isError ? "Could not read token decimals. " : decimals.data === undefined ? "Checking token decimals… " : decimals.data === 6 ? "Token reports 6 decimals. " : `Token reports ${decimals.data} decimals; 6 required. `}{(decimals.isError || decimals.data !== 6) && <button type="button" className="link-button" onClick={()=>void decimals.refetch()}>Retry</button>}</p></div>}
    </fieldset>
    <div className="actions"><button type="submit" disabled={busy||!address||!extraReady||!tokenConfigured} className="btn">{checkingToken?"Checking token…":isPending?"Confirm in your wallet…":isConfirming?"Waiting for the transaction…":"Create the mandate"}</button></div>
    {(formError || error) && <p className="notice is-refuse" role="alert">{formError || (error as any)?.shortMessage || error?.message}</p>}
    {isSuccess && hash && <div className="notice is-allow" role="status"><p>{createdId!==undefined?`Mandate ${createdId} created.`:"Transaction confirmed; creation event not verified."}</p><p className="actions">{createdId!==undefined && onCreated && <button type="button" className="link-button" onClick={()=>onCreated(createdId)}>Fund it</button>}{createdId!==undefined && <Link href={pathOn(net,`/m/${createdId}`)}>Public page</Link>}<a href={`${net.explorerUrl}/tx/${hash}`} target="_blank" rel="noopener noreferrer">Transaction</a></p></div>}
  </form><aside id="mandate-preview" className="draft" aria-label="How the mandate will read"><div className="draft-head"><h2 className="h3">How the mandate will read</h2><a className="preview-link" href="#new-mandate-form">Back to form <span aria-hidden="true">↑</span></a></div><p className="hint">Preview only; sub-caps, budgets and check-ins are set after creation.</p>{draft?<Statute law={draft} compact/>:<p className="error-text">{parsedDraft.errors[0] ?? "Complete valid rules to preview."}</p>}</aside></div>;
}
