"use client";
import {useState, type ReactNode} from "react";
import {clock,fromClock,durationSeconds,type RuleKey,type RulesDraft} from "@/lib/ruleDraft";
const UNITS=[["seconds",1n],["minutes",60n],["hours",3600n],["days",86400n]] as const;
function splitDuration(value:string):[string,bigint] {
 if (!/^\d{1,78}$/.test(value)) return [value,1n];
 const n=BigInt(value);
 for(const size of [86400n,3600n,60n]) if(n>0n && (size!==86400n||n>=172800n) && n%size===0n)return [(n/size).toString(),size];
 return [value,1n];
}
function Field({id,label,hint,children}:{id:string;label:string;hint?:string;children:ReactNode}) {return <div className="field"><label className="field-label" htmlFor={id}>{label}</label>{children}{hint&&<p className="hint">{hint}</p>}</div>;}
/** Units are explicitly selected. Invalid and overflow values remain invalid for the parent validator. */
export function DurationInput({id,value,onChange,label}:{id:string;value:string;onChange:(v:string)=>void;label?:string}){
 const [unit,setUnit]=useState(()=>splitDuration(value)[1]);
 // When an external update is not divisible by the selected unit, show exact seconds.
 const valid=/^\d{1,78}$/.test(value);
 const effectiveUnit=valid && BigInt(value)%unit!==0n ? 1n : unit;
 const displayed=valid ? (BigInt(value)/effectiveUnit).toString() : value;
 return <span className="unit-field"><input id={id} className="input" inputMode="numeric" autoComplete="off" aria-label={label} value={displayed} onChange={e=>onChange(durationSeconds(e.target.value,effectiveUnit))}/><select className="select" aria-label={`${label||'Duration'} unit`} value={effectiveUnit.toString()} onChange={e=>{const next=BigInt(e.target.value);setUnit(next);onChange(durationSeconds(displayed,next));}}>{UNITS.map(([name,n])=><option key={name} value={n.toString()}>{name}</option>)}</select></span>;
}
export function RuleInputs({draft,set,symbol,idPrefix="rule",governedExtra}:{draft:RulesDraft;set:(key:RuleKey,value:string)=>void;symbol:string;idPrefix?:string;governedExtra?:ReactNode}){
 const id=(key:string)=>`${idPrefix}-${key}`;
 const amount=(key:RuleKey)=><span className="unit-field"><input id={id(key)} className="input" inputMode="decimal" autoComplete="off" value={draft[key]} onChange={e=>set(key,e.target.value)}/><span className="unit" aria-hidden="true">{symbol}</span></span>;
 const seconds=(key:RuleKey,label:string)=><DurationInput id={id(key)} label={label} value={draft[key]} onChange={v=>set(key,v)}/>;
 const whole=(key:RuleKey)=><input id={id(key)} className="input" inputMode="numeric" autoComplete="off" value={draft[key]} onChange={e=>set(key,e.target.value)}/>;
 const anyTime=draft.activeWindowStart==='0'&&draft.activeWindowEnd==='0';
 const time=(key:'activeWindowStart'|'activeWindowEnd')=>{
  const v=draft[key]; const valid=/^\d{1,5}$/.test(v)&&BigInt(v)<=86399n;
  // Keep unexpected on-chain values visible and editable rather than truncating or silently changing them.
  return valid||anyTime?<input id={id(key)} className="input" type="time" step={1} value={anyTime?'':valid?clock(BigInt(v)):''} onChange={e=>set(key,fromClock(e.target.value))}/>:<input id={id(key)} className="input" inputMode="numeric" value={v} onChange={e=>set(key,e.target.value)}/>;
 };
 const governed=draft.exceptionMode==='1';
 return <>
 <fieldset className="form-section"><legend className="h3">Limits</legend><p className="hint">Each limit becomes a numbered section of the mandate. 0 turns a limit off. Spending windows reset after their configured duration; they are not sliding windows. Different counters can reset at different times.</p><div className="field-grid">
 <Field id={id('perTxCap')} label="§1 Per payment">{amount('perTxCap')}</Field><Field id={id('rollingWindowCap')} label="§2 Window cap">{amount('rollingWindowCap')}</Field><Field id={id('rollingWindowDuration')} label="Window length" hint="0 means 24 hours.">{seconds('rollingWindowDuration','Window length')}</Field><Field id={id('perCounterpartyCap')} label="§3 Per counterparty" hint="Within each window.">{amount('perCounterpartyCap')}</Field><Field id={id('perCategoryCap')} label="§4 Per category" hint="Within each window.">{amount('perCategoryCap')}</Field><Field id={id('absoluteCeiling')} label="§5 Absolute ceiling" hint="No payment above it, exceptions included.">{amount('absoluteCeiling')}</Field><Field id={id('cooldownSeconds')} label="§6 Cooldown">{seconds('cooldownSeconds','Cooldown')}</Field></div></fieldset>
 <fieldset className="form-section"><legend className="h3">Timing and counterparties</legend><div className="field-grid"><Field id={id('activeWindowStart')} label="§7 Active from" hint="UTC; both zero or empty means any time. Seconds are preserved.">{time('activeWindowStart')}</Field><Field id={id('activeWindowEnd')} label="§7 Active until" hint="The window can run past midnight.">{time('activeWindowEnd')}</Field><Field id={id('minCounterpartyTier')} label="§8 Minimum counterparty tier" hint="0 turns it off.">{whole('minCounterpartyTier')}</Field></div></fieldset>
 <fieldset className="form-section"><legend className="h3">§14 Exceptions</legend><div className="choices"><label className={`choice${!governed?' is-on':''}`}><input type="radio" name={id('exceptionMode')} checked={!governed} onChange={()=>set('exceptionMode','0')}/><span className="choice-title">Hard law</span><span className="hint">No exceptions. An owner can still change the rules.</span></label><label className={`choice${governed?' is-on':''}`}><input type="radio" name={id('exceptionMode')} checked={governed} onChange={()=>set('exceptionMode','1')}/><span className="choice-title">Governed</span><span className="hint">Some refusals can be overridden. Non-overridable rules are rechecked.</span></label></div>{governed&&<div className="field-grid"><Field id={id('exceptionApprovalThreshold')} label="Approvals needed">{whole('exceptionApprovalThreshold')}</Field><Field id={id('exceptionTimeDelay')} label="Or wait after one approval" hint="If both settings are zero, the owner can approve.">{seconds('exceptionTimeDelay','Exception delay')}</Field></div>}{governed&&governedExtra}</fieldset>
 <fieldset className="form-section"><legend className="h3">Rule changes and settlement</legend><div className="field-grid"><Field id={id('timelockForRuleChange')} label="§16 Rule change timelock" hint="The current timelock applies to a proposal; an owner executes queued changes.">{seconds('timelockForRuleChange','Rule change timelock')}</Field><Field id={id('preferredRail')} label="Settlement rail" hint="The owner’s preference; both rails use the same checks."><select id={id('preferredRail')} className="select" value={draft.preferredRail} onChange={e=>set('preferredRail',e.target.value)}><option value="0">HSP</option><option value="1">Direct</option><option value="2">HSP, then direct</option></select></Field></div></fieldset>
 </>;
}
