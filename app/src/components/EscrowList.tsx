"use client";
import {useEffect,useState} from "react";
import {useBlock,usePublicClient} from "wagmi";
import {parseAbiItem,formatUnits} from "viem";
import {MANDATE_ABI} from "@lex/sdk";
import {useNetwork} from "@/hooks/useNetwork";
import {useMandateWrite} from "@/hooks/useMandate";
const event=parseAbiItem("event EscrowLocked(uint256 indexed mandateId, uint256 indexed escrowId, uint256 amount)");
type Escrow = {escrowId:bigint;mandateId:bigint;amount:bigint;counterparty:`0x${string}`;state:number;lockedAt:bigint;timeout:bigint};
const statuses=["Locked", "Attested, awaiting release", "Released", "Refunded"];
export function EscrowList({id,viewer,owner,agent}:{id:bigint;viewer?:`0x${string}`;owner:boolean;agent:boolean}) {
 const net=useNetwork();
 const client=usePublicClient({chainId:net.chainId}); const {data:block}=useBlock({chainId:net.chainId,watch:true}); const [result,setResult]=useState<{id:bigint;network:string;items:Escrow[]}>(); const items = result?.id === id && result.network === net.key ? result.items : undefined; const [issue,setIssue]=useState("");const [reload,setReload]=useState(0);
 const {writeContract,isPending,isConfirming,isSuccess,hash,error}=useMandateWrite();
 useEffect(()=>{let active=true;setResult(undefined);setIssue("");if(!client||!net.mandate)return;
 (async()=>{const b=await client.getBlock();const logs=await client.getLogs({address:net.mandate,event,args:{mandateId:id},fromBlock:net.deployBlock,toBlock:b.number});const ids=[...new Set(logs.flatMap(l=>l.args.escrowId === undefined ? [] : [l.args.escrowId]))].reverse();
 const entries=await Promise.all(ids.map(escrowId=>client.readContract({address:net.mandate,abi:MANDATE_ABI,functionName:"getEscrow",args:[escrowId],blockNumber:b.number})));if(active)setResult({id,network:net.key,items:entries.filter(e=>e.mandateId===id)});})().catch(e=>{if(active)setIssue(e?.shortMessage||e?.message||"Unable to load escrow");});return ()=>{active=false;};},[client,id,reload,net.mandate,net.deployBlock]);
 useEffect(()=>{if(isSuccess)setReload(n=>n+1);},[isSuccess,hash]);
 const act=(fn:"attestEscrow"|"releaseEscrow"|"refundEscrow",escrowId:bigint)=>writeContract({chainId:net.chainId,address:net.mandate,abi:MANDATE_ABI,functionName:fn,args:[escrowId]});
 return <section className="panel-block"><h2 className="h2">Escrow</h2><p className="hint">Only the owner or a bound agent can attest. A counterparty who also holds one of those roles can attest its own escrow. Release does not re-check rules changed after lock. Discovery depends on complete event history.</p><button type="button" className="link-button" onClick={()=>setReload(n=>n+1)}>Refresh escrows</button>{issue ? <p className="error-text">{issue}</p> : !items ? <p>Loading escrow…</p> : !items.length ? <p>No escrow events found from the configured deployment block.</p> : items.map(e=><article className="escrow-item" key={e.escrowId.toString()}><h3 className="h3">Escrow #{e.escrowId.toString()} · {statuses[e.state] ?? "Unknown state"}</h3><p>{formatUnits(e.amount,6)} tokens · <span className="hex">{e.counterparty}</span></p>{e.state===0 && <p className="hint">Refund eligible at chain timestamp {(e.lockedAt+e.timeout).toString()} if still unattested.</p>}<div className="actions">{e.state===0 && (owner||agent) && <button className="btn btn-sm" disabled={isPending||isConfirming} onClick={()=>act("attestEscrow",e.escrowId)}>Attest delivery</button>}{e.state===1 && (owner||agent||!!viewer && viewer.toLowerCase()===e.counterparty.toLowerCase()) && <button className="btn btn-sm" disabled={isPending||isConfirming} onClick={()=>act("releaseEscrow",e.escrowId)}>Release</button>}{e.state===0 && block && block.timestamp>=e.lockedAt+e.timeout && viewer && <button className="btn btn-sm btn-quiet" disabled={isPending||isConfirming} onClick={()=>act("refundEscrow",e.escrowId)}>Refund to mandate</button>}</div></article>)}{error && <p className="error-text">{(error as any).shortMessage||error.message}</p>}{isSuccess && <p>Transaction confirmed.</p>}</section>;
}
