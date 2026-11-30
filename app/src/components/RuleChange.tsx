"use client";
import { useEffect, useState } from "react";
import { useBlock, usePublicClient, useReadContract } from "wagmi";
import { MANDATE_ABI } from "@lex/sdk";
import { useNetwork } from "@/hooks/useNetwork";
import { useActiveNetwork } from "@/hooks/useActiveNetwork";
import { useMandateWrite } from "@/hooks/useMandate";
import { Statute } from "./Statute";
import { RULE_FIELDS, draftFromRules, parseDraft, ruleChanges, type RuleValues } from "@/lib/ruleDraft";

export function PendingChange({id, current, owner=false, refreshKey,onConfirmed}: {id:bigint; current:RuleValues; owner?:boolean; refreshKey?:unknown; onConfirmed?:()=>void}) {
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
  const differences=ruleChanges(current, rules as RuleValues);
  return <section className="pending panel-block"><h2 className="h2">New rules proposed</h2><p>Effective after chain timestamp {effectiveAt.toString()}; the owner must execute the change. {block ? ready ? "The observed chain time has reached the deadline." : "The observed chain time has not reached the deadline." : "Chain time unavailable; refresh before applying."}</p><p className="hint">Current rules remain in force until execution. A later proposal can replace this pending change.</p>{differences.length ? <ul className="diff">{differences.map((d,i)=><li key={d.key}><strong>{i+1}. {d.label}</strong><p><del>{d.from}</del> → <ins>{d.to}</ins></p></li>)}</ul> : <p>No field differences from the currently displayed rules.</p>}{owner && <div className="actions"><button type="button" className="btn btn-sm" disabled={!ready||isPending||isConfirming} onClick={()=>writeContract({chainId:net.chainId,address:net.mandate,abi:MANDATE_ABI,functionName:"executeRuleChange",args:[id]})}>Apply new rules</button><button type="button" className="btn btn-sm btn-quiet" disabled={isPending||isConfirming} onClick={()=>writeContract({chainId:net.chainId,address:net.mandate,abi:MANDATE_ABI,functionName:"cancelRuleChange",args:[id]})}>Cancel change</button></div>}{error && <p className="error-text">{(error as any).shortMessage || error.message}</p>}{isSuccess && <p>Transaction confirmed. Refresh the mandate to see its current rules.</p>}</section>;
}

export function RuleEditor({id,current,onClose,onConfirmed}: {id:bigint;current:RuleValues;onClose:()=>void;onConfirmed:()=>void}) {
 const net = useNetwork();
 const isActive = useActiveNetwork();
 const [draft,setDraft]=useState(()=>draftFromRules(current)); const [checkError,setCheckError]=useState(""); const [checking,setChecking]=useState(false); const client=usePublicClient({chainId:net.chainId});
 const {writeContract,isPending,isConfirming,isSuccess,hash,error}=useMandateWrite(); const parsed=parseDraft(draft); const changes=parsed.rules ? ruleChanges(current,parsed.rules) : [];
 useEffect(()=>{if(isSuccess) onConfirmed();}, [isSuccess,hash]);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setCheckError("");if(!client||!parsed.rules||!changes.length)return;
 for (const key of ["activeWindowStart", "activeWindowEnd"] as const) if (BigInt(parsed.rules[key]) > 86399n && BigInt(parsed.rules[key]) !== BigInt(current[key])) { setCheckError("Edited active-window times must be between 0 and 86399 seconds after midnight UTC."); return; }
 setChecking(true);
 try { const blockNumber=await client.getBlockNumber(); const [latest,pending] = await Promise.all([client.readContract({blockNumber,address:net.mandate,abi:MANDATE_ABI,functionName:"getMandate",args:[id]}),client.readContract({blockNumber,address:net.mandate,abi:MANDATE_ABI,functionName:"getPendingRuleChange",args:[id]})]);
 if(ruleChanges(current,latest[5] as RuleValues).length) throw new Error("Rules changed while editing. Close and refresh before retrying.");
 if(pending[0]) throw new Error("A proposal is already pending. Cancel or execute it first.");
 if (!isActive()) return;
 writeContract({chainId:net.chainId,address:net.mandate,abi:MANDATE_ABI,functionName:"proposeRules",args:[id,parsed.rules as any]});
 }catch(err:any){setCheckError(err?.shortMessage||err?.message||"Could not check current rules");} finally {setChecking(false);} };
 return <form onSubmit={submit} className="panel-block"><h2 className="h2">Change the rules</h2><p className="hint">All fields are included. Amounts use six token decimals. Existing rules may change between this check and mining; verify the transaction. The current timelock applies, not the proposed one.</p><div className="rule-fields">{RULE_FIELDS.map(([key,label,kind])=><label className="field" key={key}><span className="field-label">{label}</span><input className="input" inputMode={kind === "amount" ? "decimal" : "numeric"} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></label>)}</div>{parsed.errors.length>0 && <ul className="error-text">{parsed.errors.map(e=><li key={e}>{e}</li>)}</ul>}{parsed.rules && <><h3 className="h3">Rule preview</h3><p className="hint">Separately managed controls are not included in this draft.</p><Statute law={{rules:parsed.rules as any,symbol:"tokens"}} compact /></>}<h3 className="h3">Exact changes</h3>{changes.length ? <ul className="diff">{changes.map((c,i)=><li key={c.key}><strong>{i+1}. {c.label}</strong>: {c.from} → {c.to}</li>)}</ul> : <p className="muted">No changes.</p>}<div className="actions"><button className="btn btn-sm" disabled={!client||!parsed.rules||!changes.length||checking||isPending||isConfirming}>Propose rules</button><button type="button" className="btn btn-sm btn-quiet" disabled={checking||isPending||isConfirming} onClick={onClose}>Close editor</button></div>{(checkError||error) && <p className="error-text">{checkError||(error as any)?.shortMessage||error?.message}</p>}{isSuccess && <p role="status">Transaction confirmed. Check whether the rules were applied or queued.</p>}</form>;
}
