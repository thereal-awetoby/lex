"use client";

import { useState } from "react";
import { useAccount, useWaitForTransactionReceipt } from "wagmi";
import Link from "next/link";
import { isAddress, parseEventLogs, parseUnits } from "viem";
import { MANDATE_ABI } from "@lex/sdk";
import { Statute } from "./Statute";
import { useMandateWrite } from "@/hooks/useMandate";
import { CHAIN_ID, EXPLORER_URL, TOKENS } from "@/config/contracts";

export function CreateMandate({onCreated}: {onCreated?: (id: bigint) => void}) {
  const { address } = useAccount();
  const { writeContract, mandateAddress, mandateAbi, isPending, isConfirming, isSuccess, hash, error } =
    useMandateWrite();

  const {data: receipt} = useWaitForTransactionReceipt({hash, chainId: CHAIN_ID});
  const createdId = receipt?.status === "success" ? parseEventLogs({abi: MANDATE_ABI, eventName: "MandateCreated", logs: receipt.logs.filter(l => l.address.toLowerCase() === mandateAddress.toLowerCase())})[0]?.args.mandateId : undefined;
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    perTxCap: "1",
    rollingWindowCap: "5",
    perCounterpartyCap: "0",
    perCategoryCap: "0",
    cooldownSeconds: "0",
    absoluteCeiling: "2",
    activeWindowStart: "0",
    activeWindowEnd: "0",
    timelockForRuleChange: "0",
    minCounterpartyTier: "0",
    exceptionMode: "0", // HARD_LAW
    token: TOKENS.USDT,
    agent: "",
    allowlist: "",
    denylist: "",
    approvers: "",
    approvalsRequired: "1",
    exceptionTimeDelay: "0",
  });

  const tokenSymbol = form.token === TOKENS.USDT ? "USDT" : "USDC.e";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) return;

    setFormError("");
    try {
    const toUnits = (val: string) => { if (!/^\d+(?:\.\d{1,6})?$/.test(val || "0")) throw new Error("Amounts must be non-negative, with at most 6 decimals."); return parseUnits(val || "0", 6); };

    const integer = (value: string) => { if (!/^\d{1,78}$/.test(value || "0")) throw new Error("Integer fields must be non-negative whole numbers."); const n = BigInt(value || "0"); if (n >= 2n ** 256n) throw new Error("Integer is too large."); return n; };
    const approvals = integer(form.approvalsRequired);
    if (approvals > 255n) throw new Error("Approval threshold must not exceed 255.");
    const rules = {
      perTxCap: toUnits(form.perTxCap),
      rollingWindowCap: toUnits(form.rollingWindowCap),
      rollingWindowDuration: 86400n,
      perCounterpartyCap: toUnits(form.perCounterpartyCap),
      perCategoryCap: toUnits(form.perCategoryCap),
      cooldownSeconds: integer(form.cooldownSeconds),
      activeWindowStart: 0n,
      activeWindowEnd: 0n,
      minCounterpartyTier: integer(form.minCounterpartyTier),
      absoluteCeiling: toUnits(form.absoluteCeiling),
      exceptionMode: Number(form.exceptionMode),
      preferredRail: 0, // HSP
      exceptionApprovalThreshold: form.exceptionMode === "1" ? Number(approvals) : 0,
      exceptionTimeDelay: form.exceptionMode === "1" ? integer(form.exceptionTimeDelay) : 0n,
      timelockForRuleChange: integer(form.timelockForRuleChange),
    };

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
    writeContract({ chainId: CHAIN_ID,
      address: mandateAddress,
      abi: mandateAbi,
      functionName: "createMandate",
      args: [rules, form.token as `0x${string}`, agents, allowlistAddrs, denylistAddrs, approverAddrs],
    });
    } catch (e: any) { setFormError(e?.message || "Invalid input"); }
  };

  const draftUnits = (v: string) => { try { return /^\d+(?:\.\d{1,6})?$/.test(v || "0") ? parseUnits(v || "0", 6) : 0n; } catch { return 0n; } };
  const draftInt = (v: string) => /^\d+$/.test(v) ? BigInt(v) : 0n;
  const draftList = (v: string) => v.split(",").map(s=>s.trim()).filter(a => isAddress(a)) as `0x${string}`[];
  const allow = draftList(form.allowlist);
  const draft = {symbol: tokenSymbol, rules: {perTxCap:draftUnits(form.perTxCap), rollingWindowCap:draftUnits(form.rollingWindowCap), rollingWindowDuration:86400n, perCounterpartyCap:draftUnits(form.perCounterpartyCap), perCategoryCap:draftUnits(form.perCategoryCap), cooldownSeconds:draftInt(form.cooldownSeconds), activeWindowStart:0n, activeWindowEnd:0n, minCounterpartyTier:draftInt(form.minCounterpartyTier), absoluteCeiling:draftUnits(form.absoluteCeiling), exceptionMode:Number(form.exceptionMode), exceptionApprovalThreshold:form.exceptionMode === "1" ? draftInt(form.approvalsRequired) : 0n, exceptionTimeDelay:form.exceptionMode === "1" ? draftInt(form.exceptionTimeDelay) : 0n, timelockForRuleChange:draftInt(form.timelockForRuleChange)}, allowlist:{enabled:allow.length>0,addresses:allow}, denylist:draftList(form.denylist), agentCaps:[], envelopes:[], heartbeatMaxSilence:0n};

  return (
    <div className="create-layout"><form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
      <h2 className="text-lg font-medium">Create Mandate</h2>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm text-gray-500">Per-tx cap ({tokenSymbol})</span>
          <input
            type="number"
            min="0" step="any"
            value={form.perTxCap}
            onChange={(e) => setForm({ ...form, perTxCap: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          />
        </label>
        <label className="block">
          <span className="text-sm text-gray-500">Rolling 24h cap ({tokenSymbol})</span>
          <input
            type="number"
            min="0" step="any"
            value={form.rollingWindowCap}
            onChange={(e) => setForm({ ...form, rollingWindowCap: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          />
        </label>
        <label className="block">
          <span className="text-sm text-gray-500">Per-counterparty cap</span>
          <input
            type="number"
            min="0" step="any"
            value={form.perCounterpartyCap}
            onChange={(e) => setForm({ ...form, perCounterpartyCap: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          />
        </label>
        <label className="block">
          <span className="text-sm text-gray-500">Per-category cap</span>
          <input
            type="number"
            min="0" step="any"
            value={form.perCategoryCap}
            onChange={(e) => setForm({ ...form, perCategoryCap: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          />
        </label>
        <label className="block">
          <span className="text-sm text-gray-500">Cooldown (seconds)</span>
          <input
            type="number"
            value={form.cooldownSeconds}
            onChange={(e) => setForm({ ...form, cooldownSeconds: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          />
        </label>
        <label className="block">
          <span className="text-sm text-gray-500">Exception mode</span>
          <select
            value={form.exceptionMode}
            onChange={(e) => setForm({ ...form, exceptionMode: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          >
            <option value="0">Hard law (no exceptions)</option>
            <option value="1">Governed (exceptions allowed)</option>
          </select>
        </label>
        <label className="block">
          <span className="text-sm text-gray-500">Absolute ceiling ({tokenSymbol})</span>
          <input
            type="number"
            min="0" step="any"
            value={form.absoluteCeiling}
            onChange={(e) => setForm({ ...form, absoluteCeiling: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          />
        </label>
        <label className="block">
          <span className="text-sm text-gray-500">Min counterparty tier (0 = off)</span>
          <input
            type="number"
            value={form.minCounterpartyTier}
            onChange={(e) => setForm({ ...form, minCounterpartyTier: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          />
        </label>
        <label className="block">
          <span className="text-sm text-gray-500">Rule change timelock (sec)</span>
          <input
            type="number"
            value={form.timelockForRuleChange}
            onChange={(e) => setForm({ ...form, timelockForRuleChange: e.target.value })}
            className="w-full mt-1 px-3 py-2 border rounded"
          />
        </label>
      </div>

      {form.exceptionMode === "1" && (
        <div className="space-y-3 border rounded p-3">
          <label className="block">
            <span className="text-sm text-gray-500">Approvers (comma-separated, the owner can always approve)</span>
            <input type="text" value={form.approvers} onChange={(e) => setForm({ ...form, approvers: e.target.value })}
              placeholder="0x..., 0x..." className="w-full mt-1 px-3 py-2 border rounded font-mono text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm text-gray-500">Approvals required</span>
              <input type="number" min="0" value={form.approvalsRequired} onChange={(e) => setForm({ ...form, approvalsRequired: e.target.value })}
                className="w-full mt-1 px-3 py-2 border rounded" />
            </label>
            <label className="block">
              <span className="text-sm text-gray-500">Or: time delay after 1 approval (sec)</span>
              <input type="number" min="0" value={form.exceptionTimeDelay} onChange={(e) => setForm({ ...form, exceptionTimeDelay: e.target.value })}
                className="w-full mt-1 px-3 py-2 border rounded" />
            </label>
          </div>
          <p className="text-xs text-gray-500">With 0 approvals and no delay, the owner's approval alone executes an exception.</p>
        </div>
      )}

      <label className="block">
        <span className="text-sm text-gray-500">Token</span>
        <select
          value={form.token}
          onChange={(e) => setForm({ ...form, token: e.target.value as `0x${string}` })}
          className="w-full mt-1 px-3 py-2 border rounded"
        >
          <option value={TOKENS.USDT}>USDT</option>
          <option value={TOKENS.USDC_E}>USDC.e</option>
        </select>
      </label>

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
        disabled={isPending || isConfirming || !address}
        className="px-4 py-2 bg-black text-white rounded hover:bg-gray-800 disabled:opacity-50"
      >
        {isPending ? "Confirm in wallet..." : isConfirming ? "Confirming..." : "Create Mandate"}
      </button>

      {(formError || error) && <p className="error-text" role="alert">{formError || (error as any)?.shortMessage || error?.message}</p>}
      {isSuccess && hash && (
        <p className="text-sm text-green-600">
          Created{createdId !== undefined && <> mandate #{createdId.toString()}. {onCreated && <button type="button" className="underline" onClick={() => onCreated(createdId)}>Fund mandate</button>} · <Link href={`/m/${createdId}`} className="underline">Public page</Link></>}. {" "}
          <a
            href={`${EXPLORER_URL}/tx/${hash}`}
            target="_blank"
            rel="noopener"
            className="underline"
          >
            View tx
          </a>
        </p>
      )}
    </form><aside className="draft" aria-label="How the mandate will read"><h2 className="h3">How the mandate will read</h2><p className="hint">Preview only; validate all fields before creating.</p><Statute law={draft} compact /></aside></div>
  );
}
