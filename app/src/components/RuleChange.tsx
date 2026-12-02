"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount, useBlock, usePublicClient, useReadContract } from "wagmi";
import { MANDATE_ABI } from "@lex/sdk";
import { useNetwork } from "@/hooks/useNetwork";
import { useActiveNetwork } from "@/hooks/useActiveNetwork";
import { useWalletScope } from "@/hooks/useWalletScope";
import { useMandateWrite } from "@/hooks/useMandate";
import { Statute } from "./Statute";
import { describeActiveWindow, draftFromRules, parseDraft, ruleChanges, type RuleValues } from "@/lib/ruleDraft";
import { RuleInputs } from "./RuleInputs";

export function PendingChange({id, current, owner=false, refreshKey,onConfirmed,symbol=""}: {id:bigint; current:RuleValues; owner?:boolean; refreshKey?:unknown; onConfirmed?:()=>void; symbol?:string}) {
  const net = useNetwork();
  const query = useReadContract({chainId: net.chainId, address: net.mandate, abi: MANDATE_ABI, functionName:"getPendingRuleChange", args:[id], query:{refetchInterval:15000}});
  const {data:block} = useBlock({chainId: net.chainId, watch:true});
  const {writeContract,isPending,isConfirming,isSuccess,hash,error} = useMandateWrite();
  useEffect(()=>{void query.refetch();}, [refreshKey]);
  useEffect(()=>{if(isSuccess) { void query.refetch(); onConfirmed?.(); }}, [isSuccess,hash]);
  if(query.isLoading) return <p className="muted">Checking for pending rule changes…</p>;
  if(query.error || !query.data) return <p className="error-text">Pending rule change unavailable. <button type="button" className="underline" onClick={()=>void query.refetch()}>Retry</button></p>;
  const [pending,effectiveAt,rules] = query.data; if(!pending) return null;
  const ready=block !== undefined && block.timestamp >= effectiveAt;
  const differences=ruleChanges(current, rules as RuleValues, symbol);
  const windowChanged = differences.some(d=>d.key === "activeWindowStart" || d.key === "activeWindowEnd");
  return <section className="pending panel-block"><h2 className="h2">New rules proposed</h2><p>Effective after chain timestamp {effectiveAt.toString()}; the owner must execute the change. {block ? ready ? "The observed chain time has reached the deadline." : "The observed chain time has not reached the deadline." : "Chain time unavailable; refresh before applying."}</p><p className="hint">Current rules remain in force until execution. A later proposal can replace this pending change.</p>{differences.length ? <ol className="change-list">{differences.map(d=><li key={d.key}><span className="change-label">{d.label}</span><del>{d.fromText}</del> → <ins>{d.toText}</ins></li>)}</ol> : <p>No field differences from the currently displayed rules.</p>}{windowChanged && <p>Active hours as a whole: {describeActiveWindow(current.activeWindowStart,current.activeWindowEnd)} → {describeActiveWindow(rules.activeWindowStart,rules.activeWindowEnd)}.</p>}{owner && <div className="actions"><button type="button" className="btn btn-sm" disabled={!ready||isPending||isConfirming} onClick={()=>writeContract({chainId:net.chainId,address:net.mandate,abi:MANDATE_ABI,functionName:"executeRuleChange",args:[id]})}>Apply new rules</button><button type="button" className="btn btn-sm btn-quiet" disabled={isPending||isConfirming} onClick={()=>writeContract({chainId:net.chainId,address:net.mandate,abi:MANDATE_ABI,functionName:"cancelRuleChange",args:[id]})}>Cancel change</button></div>}{error && <p className="error-text">{(error as any).shortMessage || error.message}</p>}{isSuccess && <p>Transaction confirmed. Refresh the mandate to see its current rules.</p>}</section>;
}

export function RuleEditor({id,current,onClose,onConfirmed,symbol="tokens"}: {id:bigint;current:RuleValues;onClose:()=>void;onConfirmed:()=>void;symbol?:string}) {
 const net = useNetwork();
 const {address} = useAccount();
 const isActive = useActiveNetwork();
 const isSameWallet = useWalletScope();
 const [draft,setDraft]=useState(()=>draftFromRules(current)); const [checkError,setCheckError]=useState(""); const [checking,setChecking]=useState(false); const client=usePublicClient({chainId:net.chainId});
 const currentDraft=useRef(draft); currentDraft.current=draft;
 const currentAccount=useRef(address); currentAccount.current=address;
 const {writeContract,isPending,isConfirming,isSuccess,hash,error}=useMandateWrite(); const parsed=parseDraft(draft); const changes=parsed.rules ? ruleChanges(current,parsed.rules,symbol) : [];
 useEffect(()=>{if(isSuccess) onConfirmed();}, [isSuccess,hash]);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setCheckError("");if(!client||!parsed.rules||!changes.length)return;
 for (const key of ["activeWindowStart", "activeWindowEnd"] as const) if (BigInt(parsed.rules[key]) > 86399n && BigInt(parsed.rules[key]) !== BigInt(current[key])) { setCheckError("Edited active-window times must be between 0 and 86399 seconds after midnight UTC."); return; }
 setChecking(true);
 try { const blockNumber=await client.getBlockNumber(); const [latest,pending] = await Promise.all([client.readContract({blockNumber,address:net.mandate,abi:MANDATE_ABI,functionName:"getMandate",args:[id]}),client.readContract({blockNumber,address:net.mandate,abi:MANDATE_ABI,functionName:"getPendingRuleChange",args:[id]})]);
 if(ruleChanges(current,latest[5] as RuleValues).length) throw new Error("Rules changed while editing. Close and refresh before retrying.");
 if(pending[0]) throw new Error("A proposal is already pending. Cancel or execute it first.");
 if(currentDraft.current !== draft || currentAccount.current !== address || !isSameWallet()) throw new Error("The draft or connected account changed while checking the rules. Review and submit again.");
 if (!isActive()) throw new Error("The view changed while checking the rules. Review and submit again.");
 writeContract({chainId:net.chainId,address:net.mandate,abi:MANDATE_ABI,functionName:"proposeRules",args:[id,parsed.rules as any]});
 }catch(err:any){setCheckError(err?.shortMessage||err?.message||"Could not check current rules");} finally {setChecking(false);} };
 return <form onSubmit={submit} className="panel-block console-form"><h2 className="h2">Change the rules</h2><p className="hint">All fields are included. The current timelock applies. Rules can change before mining; verify the transaction afterward.</p><RuleInputs draft={draft} set={(key,value)=>setDraft(d=>({...d,[key]:value}))} symbol={symbol} idPrefix={`edit-${id}`}/>{parsed.errors.length>0 && <ul className="notice is-refuse error-list">{parsed.errors.map(e=><li key={e}>{e}</li>)}</ul>}{parsed.rules && <><h3 className="h3">Rule preview</h3><p className="hint">Separately managed controls are not included in this draft.</p><Statute law={{rules:parsed.rules as any,symbol}} compact /></>}<h3 className="h3">Exact changes</h3>{changes.length ? <ol className="change-list">{changes.map(c=><li key={c.key}><span className="change-label">{c.label}</span><del>{c.fromText}</del> → <ins>{c.toText}</ins></li>)}</ol> : <p className="muted">No changes.</p>}{parsed.rules && changes.some(c=>c.key === "activeWindowStart" || c.key === "activeWindowEnd") && <p>Active hours as a whole: {describeActiveWindow(current.activeWindowStart,current.activeWindowEnd)} → {describeActiveWindow(parsed.rules.activeWindowStart,parsed.rules.activeWindowEnd)}.</p>}<div className="actions"><button className="btn btn-sm" disabled={!client||!parsed.rules||!changes.length||checking||isPending||isConfirming}>{checking?"Checking the current rules…":isPending?"Confirm in your wallet…":isConfirming?"Waiting for the transaction…":"Propose rules"}</button><button type="button" className="btn btn-sm btn-quiet" disabled={checking||isPending||isConfirming} onClick={onClose}>Close editor</button></div>{(checkError||error) && <p className="notice is-refuse">{checkError||(error as any)?.shortMessage||error?.message}</p>}{isSuccess && <p role="status">Transaction confirmed. Check whether the rules were applied or queued.</p>}</form>;
}
