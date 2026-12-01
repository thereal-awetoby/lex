"use client";
import {useMandateState} from "@/hooks/useMandateState";
import {duration} from "@/lib/ruleDraft";
import {fmtAmount} from "@/lib/law";
function utc(seconds:bigint) {const ms=seconds*1000n;return ms<=8640000000000000n ? new Date(Number(ms)).toISOString().replace('T',' ').replace('.000Z',' UTC') : `chain timestamp ${seconds}`;}
/** Current controls reconstructed from events and read at the same block. */
export function LimitsSummary({mandateId,refreshKey,symbol=""}:{mandateId:bigint;refreshKey?:unknown;symbol?:string}) {
 const {state,loading,error}=useMandateState(mandateId,refreshKey);
 if(error)return <p className="error-text">{error}</p>;
 if(!state)return <p className="muted">{loading?"Reading the limits…":"Limits unavailable."}</p>;
 const fmt=(n:bigint)=>`${fmtAmount(n)}${symbol?` ${symbol}`:''}`;
 return <section className="panel-block"><h2 className="h2">Where things stand</h2><dl className="kv"><div><dt>Guardian</dt><dd className={state.guardian?'hex':undefined}>{state.guardian??'None'}</dd></div><div><dt>§13 Check-ins</dt><dd>{state.heartbeatMaxSilence?`Every ${duration(state.heartbeatMaxSilence)}`:'Not required'}</dd></div></dl>
 <h3 className="h3">Agents</h3>{!state.agents.length?<p className="muted">No bound agents found.</p>:<div className="table-scroll"><table className="data-table"><thead><tr><th>Agent</th><th>§11 Sub-cap this window</th><th>§13 Check-in</th></tr></thead><tbody>{state.agents.map(a=><tr key={a.address}><td className="hex">{a.address}</td><td className="num">{a.cap===0n?'None':`${fmt(a.spentInWindow)} of ${fmt(a.cap)}`}</td><td className={a.stale?'is-refuse':undefined}>{state.heartbeatMaxSilence===0n?'Not required':a.lastHeartbeat===0n?'Never checked in':`${a.stale?'Overdue. ':''}Last at ${utc(a.lastHeartbeat)}`}</td></tr>)}</tbody></table></div>}
 <h3 className="h3">§12 Category budgets</h3>{!state.envelopes.length?<p className="muted">None found.</p>:<div className="table-scroll"><table className="data-table"><thead><tr><th>Category</th><th>Budget</th><th>Spent</th><th>Left</th></tr></thead><tbody>{state.envelopes.map(e=><tr key={e.category}><td>{e.label}</td><td className="num">{fmt(e.budget)}</td><td className="num">{fmt(e.spent)}</td><td className="num">{fmt(e.remaining)}</td></tr>)}</tbody></table></div>}
 <p className="hint">Lists depend on complete event history from the configured deployment block.</p></section>;
}
