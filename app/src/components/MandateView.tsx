"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAccount, useReadContract, usePublicClient, useWriteContract } from "wagmi";
import { useMandateRead, useMandateWrite } from "@/hooks/useMandate";
import { REASON_CODES, ERC20_ABI, MANDATE_ABI, encodeCategory } from "@lex/sdk";
import { pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
import { useActiveNetwork } from "@/hooks/useActiveNetwork";
import { formatUnits, isAddress } from "viem";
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
import { fmtAmount, tokenSymbol as symbolForToken } from "@/lib/law";
import { describeActiveWindow, describeValue, duration } from "@/lib/ruleDraft";
import { parseTokenAmount } from "@/lib/tokenAmount";
import { RelayPayment } from "./RelayPayment";

export function MandateView({initialId, initialTab = "overview"}: {initialId?: bigint; initialTab?: "overview" | "fund"}) {
  const [revision, setRevision] = useState(0);
  return <MandateDetails key={revision} initialId={revision === 0 ? initialId : undefined} initialTab={revision === 0 ? initialTab : "overview"} focusOnOpen={revision > 0} onOpenAnother={() => setRevision(n => n + 1)} />;
}

function MandateDetails({initialId, initialTab, focusOnOpen, onOpenAnother}: {initialId?: bigint; initialTab: "overview" | "fund"; focusOnOpen: boolean; onOpenAnother: () => void}) {
  const net = useNetwork();
  const [mandateIdInput, setMandateIdInput] = useState(initialId?.toString() ?? "");
  const [mandateId, setMandateId] = useState<bigint | undefined>(initialId);
  const [openError, setOpenError] = useState("");
  const { address, chainId } = useAccount();
  const wallet = useRef({address, chainId, generation: 0});
  if (wallet.current.address !== address || wallet.current.chainId !== chainId) {
    wallet.current = {address, chainId, generation: wallet.current.generation + 1};
  }
  const client = usePublicClient({chainId: net.chainId});
  const { writeContractAsync } = useWriteContract();
  const logs = useMandateLogs(mandateId);
  const [fundStatus, setFundStatus] = useState("");
  const [fundError, setFundError] = useState("");
  const [fundBusy, setFundBusy] = useState(false);
  const [fundHash, setFundHash] = useState<`0x${string}`>();
  const {data: isApprover, refetch: refetchApprover} = useReadContract({address: net.mandate, abi: MANDATE_ABI, chainId: net.chainId, functionName: "approvers", args: mandateId !== undefined && address ? [mandateId, address] : undefined, query: {enabled: mandateId !== undefined && !!address}});
  const {data: isAgent, refetch: refetchAgent} = useReadContract({address: net.mandate, abi: MANDATE_ABI, chainId: net.chainId, functionName: "isAgentBound", args: mandateId !== undefined && address ? [mandateId, address] : undefined, query: {enabled: mandateId !== undefined && !!address}});
  const { data, isLoading, refetch } = useMandateRead(mandateId);
  const { writeContract, mandateAddress, mandateAbi, isPending, isConfirming, isSuccess, hash, error: writeError } =
    useMandateWrite();

  const {state: lawState, error: lawError, reload: reloadLaw} = useMandateState(mandateId, isSuccess ? hash : undefined);
  const {data: guardianAddr, refetch: refetchGuardian} = useReadContract({address: net.mandate, abi: MANDATE_ABI, chainId: net.chainId, functionName: "guardian", args: mandateId !== undefined ? [mandateId] : undefined, query: {enabled: mandateId !== undefined}});
  const {data: heartbeatSilence, refetch: refetchHeartbeat} = useReadContract({address: net.mandate, abi: MANDATE_ABI, chainId: net.chainId, functionName: "heartbeatMaxSilence", args: mandateId !== undefined ? [mandateId] : undefined, query: {enabled: mandateId !== undefined}});
  const [capAgent, setCapAgent] = useState("");
  const [capValue, setCapValue] = useState("");
  const [envCategory, setEnvCategory] = useState("compute");
  const [envBudget, setEnvBudget] = useState("");
  const [hbSeconds, setHbSeconds] = useState("");
  const [guardianInput, setGuardianInput] = useState("");
  const [listAddress, setListAddress] = useState("");
  const [fundAmount, setFundAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawError, setWithdrawError] = useState("");
  const [limitError, setLimitError] = useState("");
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
  const isActive = useActiveNetwork(tab === "fund");

  useEffect(() => {
    if (!isSuccess) return;
    void refetch(); void refetchGuardian(); void refetchHeartbeat();
    if (address) { void refetchApprover(); void refetchAgent(); }
  }, [isSuccess, hash, refetch, refetchGuardian, refetchHeartbeat, refetchApprover, refetchAgent, address]);
  const handleLoad = () => {
    if (/^[1-9]\d{0,77}$/.test(mandateIdInput) && BigInt(mandateIdInput) < 2n ** 256n) {
      setOpenError("");
      const nextId = BigInt(mandateIdInput);
      if (nextId === mandateId) void refetch();
      else setMandateId(nextId);
    } else setOpenError("Enter a valid mandate number greater than zero.");
  };

  if (!mandateId || !data || (data as any)[0]?.toLowerCase() === "0x0000000000000000000000000000000000000000") {
    return <section className="panel-block"><h2 className="h2">Open a mandate</h2><form className="inline-form" onSubmit={e=>{e.preventDefault();handleLoad();}}><div className="field"><label className="field-label" htmlFor="open-mandate">Mandate number</label><input id="open-mandate" className="input" autoFocus={focusOnOpen} inputMode="numeric" autoComplete="off" value={mandateIdInput} onChange={e=>{setMandateIdInput(e.target.value.trim()); setOpenError("");}} aria-invalid={!!openError} aria-describedby={openError ? "open-mandate-error" : undefined} placeholder="1"/></div><button type="submit" className="btn">Open</button></form>{openError && <p id="open-mandate-error" className="error-text" role="alert">{openError}</p>}{!openError && mandateId !== undefined && <p className="muted">{isLoading?"Reading the mandate…":`Couldn’t read mandate ${mandateId}. Check the number and network.`}</p>}</section>;
  }

  const [owner, paused, token, balance, policyHash, rules] = data as any;
  const isOwner = !!address && address.toLowerCase() === owner?.toLowerCase();
  const isGuardian = !!address && typeof guardianAddr === "string" && guardianAddr.toLowerCase() === address.toLowerCase();
  const showPause = canManagePause({paused, isOwner, isApprover: Boolean(isApprover), isGuardian});
  const displaySymbol = symbolForToken(token, net.tokens);
  const tokenSymbol = displaySymbol === "tokens" ? token : displaySymbol;

  const handleFund = async () => {
    if (!client || mandateId === undefined || fundBusy) return;
    if (!address || chainId !== net.chainId) { setFundError("Connect a wallet on the app network before funding."); return; }
    const walletGeneration = wallet.current.generation;
    setFundBusy(true); setFundError(""); setFundHash(undefined);
    try {
      const tx = await fundInOrder({
        amount: fundAmount,
        approve: amount => writeContractAsync({account: address, chainId: net.chainId, address: token, abi: ERC20_ABI, functionName: "approve", args: [mandateAddress, amount]}),
        fund: amount => {
          if (!isActive() || wallet.current.generation !== walletGeneration) throw new Error("The view, account or wallet network changed after approval; funding was not submitted. Check the approval transaction before retrying");
          return writeContractAsync({account: address, chainId: net.chainId, address: mandateAddress, abi: mandateAbi, functionName: "fund", args: [mandateId, amount]});
        },
        wait: hash => client.waitForTransactionReceipt({hash}),
        onStage: setFundStatus,
        onSubmitted: (_stage, txHash) => setFundHash(txHash),
      });
      setFundHash(tx); setFundStatus("Funding confirmed."); void refetch();
    } catch (e: any) {
      setFundStatus(""); setFundError(`${e?.shortMessage || e?.message || "Funding failed"}. If a transaction was submitted, check it and any remaining token allowance before retrying.`);
    } finally { setFundBusy(false); }
  };

  const handleBindAgent = () => {
    if (!isAddress(agentAddr) || !mandateId) { setLimitError("Enter a valid agent address to bind."); return; }
    setLimitError("");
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
    <div className="mandate-view">
      <div className="mv-head">
        <div><h2 className="h2">Mandate {mandateId.toString()}</h2><p className="mv-status"><span className={paused ? "is-refuse" : "is-allow"}>{paused ? "Paused" : "Active"}</span><span className="muted">{isOwner ? "Owner" : isApprover ? "Approver" : isGuardian ? "Guardian" : isAgent ? "Bound agent" : "View only"}</span></p></div>
        <div className="actions">
          {showPause && (
            <button
              onClick={handlePause}
              disabled={isPending || isConfirming}
              className="btn btn-sm btn-quiet"
            >
              {paused ? "Unpause" : "Pause"}
            </button>
          )}
          <Link href={pathOn(net, `/m/${mandateId}`)} className="btn btn-sm btn-quiet">Public page</Link>
          <button type="button" onClick={onOpenAnother} disabled={fundBusy || isPending || isConfirming} className="btn btn-sm btn-quiet">Open another</button>
          <button onClick={() => { void refetch(); void logs.reload(); void reloadLaw(); void refetchGuardian(); void refetchHeartbeat(); if (address) { void refetchApprover(); void refetchAgent(); } setRuleRefresh(n => n + 1); }} className="btn btn-sm btn-quiet">
            Refresh
          </button>
        </div>
      </div>

      <nav className="tabs" aria-label="Mandate sections">
        {(["overview", "activity", "agents", "limits", "fund", "withdraw", "exceptions", "escrow", "relay"] as const).map(t=><button type="button" key={t} onClick={()=>setTab(t)} className="tab" aria-current={tab===t?"page":undefined}>{t[0].toUpperCase()+t.slice(1)}</button>)}
      </nav>

      {tab === "overview" && (
        <div className="space-y-3 text-sm">
          <dl className="kv"><div><dt>Balance</dt><dd className="num">{fmtAmount(balance)} {tokenSymbol}</dd></div><div><dt>Owner</dt><dd className="hex">{owner}</dd></div>
          {([['perTxCap','Rule 1 Per payment'],['rollingWindowCap','Rule 2 Window cap'],['rollingWindowDuration','Window length'],['perCounterpartyCap','Rule 3 Per counterparty'],['perCategoryCap','Rule 4 Per category'],['absoluteCeiling','Rule 5 Absolute ceiling'],['cooldownSeconds','Rule 6 Cooldown'],['minCounterpartyTier','Rule 8 Minimum tier'],['exceptionMode','Rule 14 Exceptions'],['timelockForRuleChange','Rule 16 Rule change timelock']] as const).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{describeValue(key,rules[key],tokenSymbol)}</dd></div>)}
          <div><dt>Rule 7 Active hours</dt><dd>{describeActiveWindow(rules.activeWindowStart, rules.activeWindowEnd)}</dd></div><div><dt>Rule 13 Check-ins</dt><dd>{heartbeatSilence === undefined ? "Unavailable" : heartbeatSilence > 0n ? `Every ${duration(heartbeatSilence)}` : "Not required"}</dd></div><div><dt>Guardian</dt><dd className="hex">{guardianAddr === undefined ? "Unavailable" : /^0x0{40}$/i.test(guardianAddr) ? "None" : guardianAddr}</dd></div></dl>
          <PendingChange id={mandateId} current={rules} symbol={tokenSymbol} owner={Boolean(isOwner)} refreshKey={`${isSuccess ? hash : ""}-${ruleRefresh}`} onConfirmed={() => { void refetch(); }}/>
          {isOwner && (editingRules ? <RuleEditor key={mandateId.toString()} id={mandateId} current={rules} symbol={tokenSymbol} onClose={() => setEditingRules(false)} onConfirmed={() => { void refetch(); setRuleRefresh(n=>n+1); }} /> : <button type="button" className="btn btn-sm btn-quiet" onClick={() => setEditingRules(true)}>Change the rules</button>)}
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
                aria-label="Agent address" placeholder="Agent address (0x...)"
                className="input hex-input"
              />
              <button
                onClick={handleBindAgent}
                disabled={isPending || isConfirming}
                className="btn btn-sm"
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
                aria-label="Counterparty address" placeholder="Counterparty (0x...)"
                className="input hex-input"
              />
              <input
                type="number"
                value={tierValue}
                onChange={(e) => setTierValue(e.target.value)}
                aria-label="Counterparty tier" placeholder="Tier"
                className="input w-20"
              />
              <button
                onClick={() => {
                  if (!isAddress(tierAddr) || !/^\d{1,78}$/.test(tierValue) || BigInt(tierValue) >= 2n ** 256n || !mandateId) { setLimitError("Enter a valid address and a non-negative tier within uint256."); return; }
                  setLimitError("");
                  writeContract({ chainId: net.chainId,
                    address: mandateAddress,
                    abi: mandateAbi,
                    functionName: "setCounterpartyTier",
                    args: [mandateId, tierAddr as `0x${string}`, BigInt(tierValue)],
                  });
                }}
                disabled={isPending || isConfirming}
                className="btn btn-sm"
              >
                Set
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm text-gray-500">Manage allowlist and denylist for a counterparty</p>
            <input value={listAddress} onChange={e => setListAddress(e.target.value)} placeholder="Counterparty address (0x...)" aria-label="Counterparty address for lists" className="input hex-input" />
            <div className="flex flex-wrap gap-2">
              {([['setAllowlisted', true, 'Allow'], ['setAllowlisted', false, 'Remove allow'], ['setDenylisted', true, 'Deny'], ['setDenylisted', false, 'Remove deny']] as const).map(([fn, value, label]) => <button key={label} type="button" disabled={isPending || isConfirming || !isAddress(listAddress)} className="btn btn-sm btn-quiet" onClick={() => { if (!isAddress(listAddress)) return; writeContract({chainId: net.chainId, address: mandateAddress, abi: mandateAbi, functionName: fn, args: [mandateId, listAddress, value]}); }}>{label}</button>)}
            </div>
            <p className="text-xs text-gray-500">Adding the first allowlisted address enables allowlisting. Removing all entries does not disable it.</p>
          </div>
          <div className="space-y-2"><p>Rotate agent key (sub-cap and window spending carry over; heartbeat is reset)</p><div className="flex flex-wrap gap-2"><input value={rotateOld} onChange={e=>setRotateOld(e.target.value)} aria-label="Old agent address" placeholder="Old agent 0x..." className="input flex-1"/><input value={rotateNew} onChange={e=>setRotateNew(e.target.value)} aria-label="New agent address" placeholder="New agent 0x..." className="input flex-1"/><button type="button" className="btn btn-sm" disabled={!isAddress(rotateOld)||!isAddress(rotateNew)||isPending||isConfirming} onClick={()=>{if(isAddress(rotateOld)&&isAddress(rotateNew))writeContract({chainId:net.chainId,address:mandateAddress,abi:mandateAbi,functionName:"rotateAgent",args:[mandateId,rotateOld,rotateNew]});}}>Rotate</button></div></div>
          <div className="space-y-2">
            <p className="text-sm text-gray-500">Revoke agent</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={revokeAddr}
                onChange={(e) => setRevokeAddr(e.target.value)}
                aria-label="Agent address" placeholder="Agent address (0x...)"
                className="input hex-input"
              />
              <button
                onClick={() => {
                  if (!isAddress(revokeAddr) || !mandateId) { setLimitError("Enter a valid agent address to revoke."); return; }
                  setLimitError("");
                  writeContract({ chainId: net.chainId,
                    address: mandateAddress,
                    abi: mandateAbi,
                    functionName: "revokeAgent",
                    args: [mandateId, revokeAddr as `0x${string}`],
                  });
                }}
                disabled={isPending || isConfirming}
                className="btn btn-sm btn-danger"
              >
                Revoke
              </button>
            </div>
          </div>
          {limitError && <p className="error-text" role="alert">{limitError}</p>}
        </div>
      )}

      {tab === "limits" && (
        <div className="space-y-6">
          <LimitsSummary mandateId={mandateId} refreshKey={`${isSuccess ? hash : ""}-${ruleRefresh}`} symbol={tokenSymbol} />
          {isOwner && <div className="space-y-5">
          <LimitRow label={`Agent sub-cap per window in ${tokenSymbol} (0 = off)`} busy={isPending || isConfirming} fields={[
            {value: capAgent, set: setCapAgent, placeholder: "Agent (0x...)"}, {value: capValue, set: setCapValue, placeholder: "Cap"}
          ]} onSubmit={() => { try { if (!isAddress(capAgent)) throw new Error("Enter a valid agent address."); const value = parseTokenAmount(capValue, true); setLimitError(""); writeContract({ chainId: net.chainId,address: mandateAddress, abi: mandateAbi, functionName: "setAgentCap", args: [mandateId, capAgent, value]}); } catch(e) { setLimitError(e instanceof Error ? e.message : "Invalid cap."); } }} />
          <LimitRow label={`Category envelope, total budget in ${tokenSymbol} (0 = remove)`} busy={isPending || isConfirming} fields={[
            {value: envCategory, set: setEnvCategory, placeholder: "Category"}, {value: envBudget, set: setEnvBudget, placeholder: "Budget"}
          ]} onSubmit={() => { try { if (!envCategory || new TextEncoder().encode(envCategory).length > 32) throw new Error("Enter a category of up to 32 UTF-8 bytes."); const value = parseTokenAmount(envBudget, true); setLimitError(""); writeContract({ chainId: net.chainId,address: mandateAddress, abi: mandateAbi, functionName: "setEnvelope", args: [mandateId, encodeCategory(envCategory), value]}); } catch(e) { setLimitError(e instanceof Error ? e.message : "Invalid budget."); } }} />
          <LimitRow label="Heartbeat seconds (0 = off)" busy={isPending || isConfirming} fields={[
            {value: hbSeconds, set: setHbSeconds, placeholder: "Seconds"}
          ]} onSubmit={() => { if (!/^\d{1,78}$/.test(hbSeconds) || BigInt(hbSeconds) >= 2n ** 256n) { setLimitError("Enter a non-negative heartbeat duration within uint256."); return; } setLimitError(""); writeContract({ chainId: net.chainId,address: mandateAddress, abi: mandateAbi, functionName: "setHeartbeatPolicy", args: [mandateId, BigInt(hbSeconds)]}); }} />
          <LimitRow label="Guardian (zero address removes it)" busy={isPending || isConfirming} fields={[
            {value: guardianInput, set: setGuardianInput, placeholder: "Guardian (0x...)"}
          ]} onSubmit={() => { if (!isAddress(guardianInput)) { setLimitError("Enter a valid guardian address."); return; } setLimitError(""); writeContract({ chainId: net.chainId,address: mandateAddress, abi: mandateAbi, functionName: "setGuardian", args: [mandateId, guardianInput]}); }} />
          {limitError && <p className="error-text" role="alert">{limitError}</p>}
          </div>}
        </div>
      )}

      {tab === "fund" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text" inputMode="decimal" aria-label={`Funding amount in ${tokenSymbol}`}
              disabled={fundBusy}
              value={fundAmount}
              onChange={(e) => setFundAmount(e.target.value)}
              placeholder={`Amount (${tokenSymbol})`}
              className="input"
            />
            <button
              onClick={handleFund}
              disabled={isPending || isConfirming || fundBusy || !client}
              className="btn btn-sm"
            >
              {fundBusy ? "Funding..." : "Fund"}
            </button>
          </div>
          <p className="text-xs text-gray-500">
            Two transactions: approve + fund. Funding is submitted only after approval confirms.
          </p>
          {fundStatus && <p className="text-sm" role="status">{fundStatus}</p>}
          {fundError && <p className="text-sm text-red-700" role="alert">{fundError}</p>}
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
              type="text" inputMode="decimal" aria-label={`Withdrawal amount in ${tokenSymbol}`}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder={`Amount (${tokenSymbol})`}
              className="input"
            />
            <button
              onClick={() => {
                if (!mandateId) return;
                let amount: bigint;
                try { amount = parseTokenAmount(withdrawAmount); setWithdrawError(""); }
                catch (err) { setWithdrawError(err instanceof Error ? err.message : "Invalid amount."); return; }
                writeContract({ chainId: net.chainId,
                  address: mandateAddress,
                  abi: mandateAbi,
                  functionName: "withdraw",
                  args: [mandateId, amount],
                });
              }}
              disabled={isPending || isConfirming}
              className="btn btn-sm"
            >
              Withdraw
            </button>
          </div>
          {withdrawError && <p className="error-text" role="alert">{withdrawError}</p>}
        </div>
      )}

      {tab === "escrow" && <EscrowList id={mandateId} viewer={address} owner={Boolean(isOwner)} agent={Boolean(isAgent)} />}
      {tab === "relay" && <RelayPayment mandateId={mandateId} symbol={tokenSymbol} />}

      {tab === "exceptions" && (
        <div className="text-sm text-gray-500 space-y-3">
          <p>Approvers: {lawError ? "unavailable" : !lawState ? "loading…" : lawState.approvers.length ? lawState.approvers.join(", ") : "none found in event history"}. Event history may be incomplete.</p>
          {isOwner && <div className="space-y-2"><p>Manage approvers (they can approve/reject exceptions and pause the mandate).</p><input className="input" value={approverAddr} onChange={e=>setApproverAddr(e.target.value)} aria-label="Approver address" placeholder="Approver 0x..."/><div className="actions">{([['addApprover','Add'],['removeApprover','Remove']] as const).map(([fn,label])=><button key={fn} type="button" className="btn btn-sm btn-quiet" disabled={!isAddress(approverAddr)||isPending||isConfirming} onClick={()=>{if(isAddress(approverAddr))writeContract({chainId:net.chainId,address:mandateAddress,abi:mandateAbi,functionName:fn,args:[mandateId,approverAddr]});}}>{label}</button>)}</div></div>}
          {Number(rules.exceptionMode) === 0 ? <p>This mandate uses hard law. No exceptions are possible.</p> : <>
            <button type="button" className="underline mb-2" onClick={() => void logs.reload()}>Refresh exception requests</button>
            {logs.loading && <p>Loading exception requests...</p>}
            {logs.error && <p className="text-red-700">{logs.error}</p>}
            {!logs.loading && !logs.error && <ExceptionQueue exceptionIds={logs.exceptionIds} canAct={Boolean(isOwner || isApprover)} canExecute={Boolean(isOwner || isApprover || isAgent)} timeDelay={rules.exceptionTimeDelay} symbol={tokenSymbol} />}
          </>}
        </div>
      )}

      {(isPending || isConfirming) && <p role="status">{isPending ? "Confirm the transaction in your wallet…" : "Waiting for transaction confirmation…"}</p>}
      {writeError && <p className="text-sm text-red-700">{(writeError as any).shortMessage || writeError.message}</p>}
      {isSuccess && hash && (
        <p className="text-sm text-green-600">
          Last action confirmed.{" "}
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
  return <div className="space-y-2"><p className="text-sm text-gray-500">{label}</p><div className="flex gap-2">{fields.map(f => <input key={f.placeholder} value={f.value} onChange={e => f.set(e.target.value)} placeholder={f.placeholder} aria-label={`${label}: ${f.placeholder}`} className="input min-w-0 flex-1"/>)}<button type="button" onClick={onSubmit} disabled={busy} className="btn btn-sm">Set</button></div></div>;
}
