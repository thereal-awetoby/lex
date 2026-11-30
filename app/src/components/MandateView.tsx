"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAccount, useReadContract, usePublicClient, useWriteContract } from "wagmi";
import { useMandateRead, useMandateWrite } from "@/hooks/useMandate";
import { REASON_CODES, ERC20_ABI, MANDATE_ABI, encodeCategory } from "@lex/sdk";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import { useActiveNetwork } from "@/hooks/useActiveNetwork";
import { formatUnits, parseUnits, isAddress } from "viem";
import { LimitsSummary } from "./LimitsSummary";
import { ExceptionQueue } from "./ExceptionQueue";
import { useMandateLogs } from "@/hooks/useMandateLogs";
import { useMandateState } from "@/hooks/useMandateState";
import { ActivityFeed } from "./ActivityFeed";
import { Statute } from "./Statute";
import { PendingChange, RuleEditor } from "./RuleChange";
import { EscrowList } from "./EscrowList";
import { fundInOrder } from "@/lib/funding";
import { canManagePause } from "@/lib/pause";
import { tokenSymbol as symbolForToken } from "@/lib/law";
import { RelayPayment } from "./RelayPayment";

export function MandateView({initialId, initialTab = "overview"}: {initialId?: bigint; initialTab?: "overview" | "fund"}) {
  const net = useNetwork();
  const isActive = useActiveNetwork();
  const [mandateIdInput, setMandateIdInput] = useState(initialId?.toString() ?? "");
  const [mandateId, setMandateId] = useState<bigint | undefined>(initialId);
  const { address } = useAccount();
  const client = usePublicClient({chainId: net.chainId});
  const { writeContractAsync } = useWriteContract();
  const logs = useMandateLogs(mandateId);
  const [fundStatus, setFundStatus] = useState("");
  const [fundError, setFundError] = useState("");
  const [fundBusy, setFundBusy] = useState(false);
  const [fundHash, setFundHash] = useState<`0x${string}`>();
  const {data: isApprover} = useReadContract({address: net.mandate, abi: MANDATE_ABI, chainId: net.chainId, functionName: "approvers", args: mandateId !== undefined && address ? [mandateId, address] : undefined, query: {enabled: mandateId !== undefined && !!address}});
  const {data: isAgent} = useReadContract({address: net.mandate, abi: MANDATE_ABI, chainId: net.chainId, functionName: "isAgentBound", args: mandateId !== undefined && address ? [mandateId, address] : undefined, query: {enabled: mandateId !== undefined && !!address}});
  const { data, isLoading, refetch } = useMandateRead(mandateId);
  const { writeContract, mandateAddress, mandateAbi, isPending, isConfirming, isSuccess, hash, error: writeError } =
    useMandateWrite();

  const {state: lawState, error: lawError} = useMandateState(mandateId, isSuccess ? hash : undefined);
  const {data: guardianAddr} = useReadContract({address: net.mandate, abi: MANDATE_ABI, chainId: net.chainId, functionName: "guardian", args: mandateId !== undefined ? [mandateId] : undefined, query: {enabled: mandateId !== undefined}});
  const {data: heartbeatSilence} = useReadContract({address: net.mandate, abi: MANDATE_ABI, chainId: net.chainId, functionName: "heartbeatMaxSilence", args: mandateId !== undefined ? [mandateId] : undefined, query: {enabled: mandateId !== undefined}});
  const [capAgent, setCapAgent] = useState("");
  const [capValue, setCapValue] = useState("");
  const [envCategory, setEnvCategory] = useState("compute");
  const [envBudget, setEnvBudget] = useState("");
  const [hbSeconds, setHbSeconds] = useState("");
  const [guardianInput, setGuardianInput] = useState("");
  const [listAddress, setListAddress] = useState("");
  const [fundAmount, setFundAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [agentAddr, setAgentAddr] = useState("");
  const [revokeAddr, setRevokeAddr] = useState("");
  const [tierAddr, setTierAddr] = useState("");
  const [tierValue, setTierValue] = useState("");
  const [ruleRefresh, setRuleRefresh] = useState(0);
  const [editingRules, setEditingRules] = useState(false);
  const [rotateOld, setRotateOld] = useState("");
  const [rotateNew, setRotateNew] = useState("");
  const [approverAddr, setApproverAddr] = useState("");
  const [tab, setTab] = useState<"overview" | "activity" | "agents" | "limits" | "fund" | "withdraw" | "exceptions" | "escrow" | "relay">(initialTab);

  useEffect(() => { if (isSuccess) void refetch(); }, [isSuccess, hash, refetch]);
  const handleLoad = () => {
    if (/^[1-9]\d*$/.test(mandateIdInput)) setMandateId(BigInt(mandateIdInput));
  };

  if (!mandateId || !data) {
    return (
      <div className="space-y-3">
        <h2 className="text-lg font-medium">View Mandate</h2>
        <div className="flex gap-2">
          <input
            type="number"
            value={mandateIdInput}
            onChange={(e) => setMandateIdInput(e.target.value)}
            placeholder="Mandate ID"
            className="px-3 py-2 border rounded w-40"
          />
          <button onClick={handleLoad} className="px-4 py-2 bg-black text-white rounded">
            Load
          </button>
        </div>
      </div>
    );
  }

  const [owner, paused, token, balance, policyHash, rules] = data as any;
  const isOwner = !!address && address.toLowerCase() === owner?.toLowerCase();
  const isGuardian = !!address && typeof guardianAddr === "string" && guardianAddr.toLowerCase() === address.toLowerCase();
  const showPause = canManagePause({paused, isOwner, isApprover: Boolean(isApprover), isGuardian});
  const displaySymbol = symbolForToken(token, net.tokens);
  const tokenSymbol = displaySymbol === "tokens" ? token : displaySymbol;

  const handleFund = async () => {
    if (!client || mandateId === undefined || fundBusy) return;
    setFundBusy(true); setFundError(""); setFundHash(undefined);
    try {
      const tx = await fundInOrder({
        amount: fundAmount,
        approve: amount => writeContractAsync({chainId: net.chainId, address: token, abi: ERC20_ABI, functionName: "approve", args: [mandateAddress, amount]}),
        fund: amount => {
          if (!isActive()) throw new Error("Page changed after approval; funding was not submitted. Check the approval transaction before retrying");
          return writeContractAsync({chainId: net.chainId, address: mandateAddress, abi: mandateAbi, functionName: "fund", args: [mandateId, amount]});
        },
        wait: hash => client.waitForTransactionReceipt({hash}),
        onStage: setFundStatus,
        onSubmitted: (_stage, txHash) => setFundHash(txHash),
      });
      setFundHash(tx); setFundStatus("Funding confirmed."); void refetch();
    } catch (e: any) {
      setFundStatus(""); setFundError(`${e?.shortMessage || e?.message || "Funding failed"}. If a transaction was submitted, check it before retrying.`);
    } finally { setFundBusy(false); }
  };

  const handleBindAgent = () => {
    if (!agentAddr || !mandateId) return;
    writeContract({ chainId: net.chainId,
      address: mandateAddress,
      abi: mandateAbi,
      functionName: "bindAgent",
      args: [mandateId, agentAddr as `0x${string}`],
    });
  };

  const handlePause = () => {
    if (!mandateId) return;
    writeContract({ chainId: net.chainId,
      address: mandateAddress,
      abi: mandateAbi,
      functionName: paused ? "unpause" : "pause",
      args: [mandateId],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Mandate #{mandateId.toString()}</h2>
        <div className="flex gap-2">
          {paused && (
            <span className="px-2 py-1 bg-red-100 text-red-700 text-xs rounded">PAUSED</span>
          )}
          {showPause && (
            <button
              onClick={handlePause}
              disabled={isPending || isConfirming}
              className="px-3 py-1 border rounded text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              {paused ? "Unpause" : "Pause"}
            </button>
          )}
          <Link href={pathOn(net, `/m/${mandateId}`)} className="px-3 py-1 border rounded text-sm">Public page</Link>
          <button onClick={() => { void refetch(); void logs.reload(); }} className="px-3 py-1 border rounded text-sm">
            Refresh
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b">
        {(["overview", "activity", "agents", "limits", "fund", "withdraw", "exceptions", "escrow", "relay"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm capitalize ${
              tab === t ? "border-b-2 border-black font-medium" : "text-gray-500"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-gray-500">Owner</span>
              <p className="font-mono text-xs break-all">{owner}</p>
            </div>
            <div>
              <span className="text-gray-500">Balance</span>
              <p>
                {formatUnits(balance, 6)} {tokenSymbol}
              </p>
            </div>
            <div>
              <span className="text-gray-500">Per-tx cap</span>
              <p>{formatUnits(rules.perTxCap, 6)}</p>
            </div>
            <div>
              <span className="text-gray-500">Rolling 24h cap</span>
              <p>{formatUnits(rules.rollingWindowCap, 6)}</p>
            </div>
            <div>
              <span className="text-gray-500">Per-counterparty cap</span>
              <p>{formatUnits(rules.perCounterpartyCap, 6)}</p>
            </div>
            <div>
              <span className="text-gray-500">Per-category cap</span>
              <p>{formatUnits(rules.perCategoryCap, 6)}</p>
            </div>
            <div>
              <span className="text-gray-500">Cooldown</span>
              <p>{rules.cooldownSeconds.toString()}s</p>
            </div>
            <div>
              <span className="text-gray-500">Exception mode</span>
              <p>{Number(rules.exceptionMode) === 0 ? "Hard law" : "Governed"}</p>
            </div>
            <div>
              <span className="text-gray-500">Absolute ceiling</span>
              <p>{formatUnits(rules.absoluteCeiling, 6)}</p>
            </div>
            <div>
              <span className="text-gray-500">Rule change timelock</span>
              <p>{rules.timelockForRuleChange.toString()}s</p>
            </div>
            <div><span className="text-gray-500">Heartbeat</span><p>{heartbeatSilence && heartbeatSilence > 0n ? `every ${heartbeatSilence}s` : "off"}</p></div>
            <div><span className="text-gray-500">Guardian</span><p className="font-mono text-xs break-all">{guardianAddr || "none"}</p></div>
            {(rules.activeWindowStart > 0n || rules.activeWindowEnd > 0n) && (
              <>
                <div>
                  <span className="text-gray-500">Active window start</span>
                  <p>{rules.activeWindowStart.toString()}s from midnight</p>
                </div>
                <div>
                  <span className="text-gray-500">Active window end</span>
                  <p>{rules.activeWindowEnd.toString()}s from midnight</p>
                </div>
              </>
            )}
          </div>
          <PendingChange id={mandateId} current={rules} owner={Boolean(isOwner)} refreshKey={`${isSuccess ? hash : ""}-${ruleRefresh}`} onConfirmed={() => { void refetch(); }}/>
          {isOwner && (editingRules ? <RuleEditor key={mandateId.toString()} id={mandateId} current={rules} onClose={() => setEditingRules(false)} onConfirmed={() => { void refetch(); setRuleRefresh(n=>n+1); }} /> : <button type="button" className="btn btn-sm btn-quiet" onClick={() => setEditingRules(true)}>Change the rules</button>)}
          <h3 className="h2 pt-6">The rules</h3>
          {lawError && <p className="error-text">Some controls could not be loaded: {lawError}</p>}
          <Statute law={{rules, symbol: tokenSymbol, guardian: lawState?.guardian, heartbeatMaxSilence: lawState?.heartbeatMaxSilence, allowlist: lawState?.allowlist, denylist: lawState?.denylist, agentCaps: lawState?.agents, envelopes: lawState?.envelopes}} />
          <p className="hint">Lists depend on complete event history from the configured deployment block.</p>
          <div>
            <span className="text-gray-500">Policy hash</span>
            <p className="font-mono text-xs break-all">{policyHash}</p>
          </div>
        </div>
      )}

      {tab === "activity" && <section className="panel-block"><h2 className="h2">Activity</h2><ActivityFeed decisions={logs.decisions} loading={logs.loading} error={logs.error} symbol={tokenSymbol} /></section>}
      {(tab === "agents" || tab === "withdraw") && !isOwner && <p className="notice">Only the owner can manage this section. Connect the owner’s wallet to make changes.</p>}

      {tab === "agents" && isOwner && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm text-gray-500">Bind agent</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={agentAddr}
                onChange={(e) => setAgentAddr(e.target.value)}
                placeholder="Agent address (0x...)"
                className="flex-1 px-3 py-2 border rounded font-mono text-sm"
              />
              <button
                onClick={handleBindAgent}
                disabled={isPending || isConfirming}
                className="px-4 py-2 bg-black text-white rounded text-sm disabled:opacity-50"
              >
                Bind
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm text-gray-500">
              Counterparty tier (spends need tier ≥ {rules.minCounterpartyTier.toString()})
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={tierAddr}
                onChange={(e) => setTierAddr(e.target.value)}
                placeholder="Counterparty (0x...)"
                className="flex-1 px-3 py-2 border rounded font-mono text-sm"
              />
              <input
                type="number"
                value={tierValue}
                onChange={(e) => setTierValue(e.target.value)}
                placeholder="Tier"
                className="w-20 px-3 py-2 border rounded text-sm"
              />
              <button
                onClick={() => {
                  if (!tierAddr || tierValue === "" || !mandateId) return;
                  writeContract({ chainId: net.chainId,
                    address: mandateAddress,
                    abi: mandateAbi,
                    functionName: "setCounterpartyTier",
                    args: [mandateId, tierAddr as `0x${string}`, BigInt(tierValue)],
                  });
                }}
                disabled={isPending || isConfirming}
                className="px-4 py-2 bg-black text-white rounded text-sm disabled:opacity-50"
              >
                Set
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm text-gray-500">Manage allowlist and denylist for a counterparty</p>
            <input value={listAddress} onChange={e => setListAddress(e.target.value)} placeholder="Counterparty address (0x...)" className="w-full px-3 py-2 border rounded font-mono text-sm" />
            <div className="flex flex-wrap gap-2">
              {([['setAllowlisted', true, 'Allow'], ['setAllowlisted', false, 'Remove allow'], ['setDenylisted', true, 'Deny'], ['setDenylisted', false, 'Remove deny']] as const).map(([fn, value, label]) => <button key={label} type="button" disabled={isPending || isConfirming || !isAddress(listAddress)} className="px-3 py-1 border rounded disabled:opacity-50" onClick={() => { if (!isAddress(listAddress)) return; writeContract({chainId: net.chainId, address: mandateAddress, abi: mandateAbi, functionName: fn, args: [mandateId, listAddress, value]}); }}>{label}</button>)}
            </div>
            <p className="text-xs text-gray-500">Adding the first allowlisted address enables allowlisting. Removing all entries does not disable it.</p>
          </div>
          <div className="space-y-2"><p>Rotate agent key (sub-cap and window spending carry over; heartbeat is reset)</p><div className="flex flex-wrap gap-2"><input value={rotateOld} onChange={e=>setRotateOld(e.target.value)} placeholder="Old agent 0x..." className="input flex-1"/><input value={rotateNew} onChange={e=>setRotateNew(e.target.value)} placeholder="New agent 0x..." className="input flex-1"/><button type="button" className="btn btn-sm" disabled={!isAddress(rotateOld)||!isAddress(rotateNew)||isPending||isConfirming} onClick={()=>{if(isAddress(rotateOld)&&isAddress(rotateNew))writeContract({chainId:net.chainId,address:mandateAddress,abi:mandateAbi,functionName:"rotateAgent",args:[mandateId,rotateOld,rotateNew]});}}>Rotate</button></div></div>
          <div className="space-y-2">
            <p className="text-sm text-gray-500">Revoke agent</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={revokeAddr}
                onChange={(e) => setRevokeAddr(e.target.value)}
                placeholder="Agent address (0x...)"
                className="flex-1 px-3 py-2 border rounded font-mono text-sm"
              />
              <button
                onClick={() => {
                  if (!revokeAddr || !mandateId) return;
                  writeContract({ chainId: net.chainId,
                    address: mandateAddress,
                    abi: mandateAbi,
                    functionName: "revokeAgent",
                    args: [mandateId, revokeAddr as `0x${string}`],
                  });
                }}
                disabled={isPending || isConfirming}
                className="px-4 py-2 bg-red-600 text-white rounded text-sm disabled:opacity-50"
              >
                Revoke
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === "limits" && (
        <div className="space-y-6">
          <LimitsSummary mandateId={mandateId} refreshKey={isSuccess ? hash : undefined} />
          {isOwner && <div className="space-y-5">
          <LimitRow label="Agent sub-cap per window (0 = off)" busy={isPending || isConfirming} fields={[
            {value: capAgent, set: setCapAgent, placeholder: "Agent (0x...)"}, {value: capValue, set: setCapValue, placeholder: "Cap"}
          ]} onSubmit={() => { if (!isAddress(capAgent) || capValue === "") return; writeContract({ chainId: net.chainId,address: mandateAddress, abi: mandateAbi, functionName: "setAgentCap", args: [mandateId, capAgent, parseUnits(capValue, 6)]}); }} />
          <LimitRow label="Category envelope, total budget (0 = remove)" busy={isPending || isConfirming} fields={[
            {value: envCategory, set: setEnvCategory, placeholder: "Category"}, {value: envBudget, set: setEnvBudget, placeholder: "Budget"}
          ]} onSubmit={() => { if (!envCategory || new TextEncoder().encode(envCategory).length > 32 || envBudget === "") return; writeContract({ chainId: net.chainId,address: mandateAddress, abi: mandateAbi, functionName: "setEnvelope", args: [mandateId, encodeCategory(envCategory), parseUnits(envBudget, 6)]}); }} />
          <LimitRow label="Heartbeat seconds (0 = off)" busy={isPending || isConfirming} fields={[
            {value: hbSeconds, set: setHbSeconds, placeholder: "Seconds"}
          ]} onSubmit={() => { if (!/^\d+$/.test(hbSeconds)) return; writeContract({ chainId: net.chainId,address: mandateAddress, abi: mandateAbi, functionName: "setHeartbeatPolicy", args: [mandateId, BigInt(hbSeconds)]}); }} />
          <LimitRow label="Guardian (zero address removes it)" busy={isPending || isConfirming} fields={[
            {value: guardianInput, set: setGuardianInput, placeholder: "Guardian (0x...)"}
          ]} onSubmit={() => { if (!isAddress(guardianInput)) return; writeContract({ chainId: net.chainId,address: mandateAddress, abi: mandateAbi, functionName: "setGuardian", args: [mandateId, guardianInput]}); }} />
          </div>}
        </div>
      )}

      {tab === "fund" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              type="number"
              value={fundAmount}
              onChange={(e) => setFundAmount(e.target.value)}
              placeholder={`Amount (${tokenSymbol})`}
              className="flex-1 px-3 py-2 border rounded"
            />
            <button
              onClick={handleFund}
              disabled={isPending || isConfirming || fundBusy || !client}
              className="px-4 py-2 bg-black text-white rounded text-sm disabled:opacity-50"
            >
              {fundBusy ? "Funding..." : "Fund"}
            </button>
          </div>
          <p className="text-xs text-gray-500">
            Two transactions: approve + fund. Funding is submitted only after approval confirms.
          </p>
          {fundStatus && <p className="text-sm">{fundStatus}</p>}
          {fundError && <p className="text-sm text-red-700">{fundError}</p>}
          {fundHash && <a className="text-sm underline" href={`${net.explorerUrl}/tx/${fundHash}`} target="_blank" rel="noopener noreferrer">View latest approval or funding transaction</a>}
        </div>
      )}

      {tab === "withdraw" && isOwner && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">
            Withdraw unspent funds back to your wallet. Balance: {formatUnits(balance, 6)} {tokenSymbol}
          </p>
          <div className="flex gap-2">
            <input
              type="number"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder={`Amount (${tokenSymbol})`}
              className="flex-1 px-3 py-2 border rounded"
            />
            <button
              onClick={() => {
                if (!withdrawAmount || !mandateId) return;
                const amount = BigInt(Math.floor(Number(withdrawAmount) * 1e6));
                writeContract({ chainId: net.chainId,
                  address: mandateAddress,
                  abi: mandateAbi,
                  functionName: "withdraw",
                  args: [mandateId, amount],
                });
              }}
              disabled={isPending || isConfirming}
              className="px-4 py-2 bg-black text-white rounded text-sm disabled:opacity-50"
            >
              Withdraw
            </button>
          </div>
        </div>
      )}

      {tab === "escrow" && <EscrowList id={mandateId} viewer={address} owner={Boolean(isOwner)} agent={Boolean(isAgent)} />}
      {tab === "relay" && <RelayPayment mandateId={mandateId} />}

      {tab === "exceptions" && (
        <div className="text-sm text-gray-500 space-y-3">
          <p>Approvers: {lawError ? "unavailable" : !lawState ? "loading…" : lawState.approvers.length ? lawState.approvers.join(", ") : "none found in event history"}. Event history may be incomplete.</p>
          {isOwner && <div className="space-y-2"><p>Manage approvers (they can approve/reject exceptions and pause the mandate).</p><input className="input" value={approverAddr} onChange={e=>setApproverAddr(e.target.value)} placeholder="Approver 0x..."/><div className="actions">{([['addApprover','Add'],['removeApprover','Remove']] as const).map(([fn,label])=><button key={fn} type="button" className="btn btn-sm btn-quiet" disabled={!isAddress(approverAddr)||isPending||isConfirming} onClick={()=>{if(isAddress(approverAddr))writeContract({chainId:net.chainId,address:mandateAddress,abi:mandateAbi,functionName:fn,args:[mandateId,approverAddr]});}}>{label}</button>)}</div></div>}
          {Number(rules.exceptionMode) === 0 ? <p>This mandate uses hard law. No exceptions are possible.</p> : <>
            <button type="button" className="underline mb-2" onClick={() => void logs.reload()}>Refresh exception requests</button>
            {logs.loading && <p>Loading exception requests...</p>}
            {logs.error && <p className="text-red-700">{logs.error}</p>}
            {!logs.loading && !logs.error && <ExceptionQueue exceptionIds={logs.exceptionIds} canAct={Boolean(isOwner || isApprover)} canExecute={Boolean(isOwner || isApprover || isAgent)} timeDelay={rules.exceptionTimeDelay} />}
          </>}
        </div>
      )}

      {writeError && <p className="text-sm text-red-700">{(writeError as any).shortMessage || writeError.message}</p>}
      {isSuccess && hash && (
        <p className="text-sm text-green-600">
          Done.{" "}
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
    </div>
  );
}

function LimitRow({label, fields, onSubmit, busy}: {label: string; fields: {value: string; set: (v: string) => void; placeholder: string}[]; onSubmit: () => void; busy: boolean}) {
  return <div className="space-y-2"><p className="text-sm text-gray-500">{label}</p><div className="flex gap-2">{fields.map(f => <input key={f.placeholder} value={f.value} onChange={e => f.set(e.target.value)} placeholder={f.placeholder} className="min-w-0 flex-1 px-3 py-2 border rounded text-sm"/>)}<button type="button" onClick={onSubmit} disabled={busy} className="px-4 py-2 bg-black text-white rounded text-sm disabled:opacity-50">Set</button></div></div>;
}
