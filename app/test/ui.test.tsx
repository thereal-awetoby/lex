import test from "node:test";
import assert from "node:assert/strict";
import React, {useState} from "react";
import {act, create, type ReactTestRenderer} from "react-test-renderer";
import {renderToStaticMarkup} from "react-dom/server";
import {ActivityFeed} from "../src/components/ActivityFeed";
import {Simulator} from "../src/components/landing/Simulator";
import {DurationInput, RuleInputs} from "../src/components/RuleInputs";
import {draftFromRules} from "../src/lib/ruleDraft";
import {EXAMPLE_RULES} from "../src/lib/policySeal";

const sleep = (ms:number) => new Promise(resolve => setTimeout(resolve,ms));
const button = (r:ReactTestRenderer, text:string) => r.root.findAllByType("button").find(b=>b.children.includes(text))!;
const textOf = (node: any): string => typeof node === "string" ? node : (node.children ?? []).map(textOf).join("");

test("walkthrough starts in view, pauses in place and can restart", async () => {
  const previousWindow = globalThis.window;
  (globalThis as any).window = {matchMedia:()=>({matches:false})};
  let r!:ReactTestRenderer;
  try {
    await act(async()=> { r=create(<Simulator/>, {createNodeMock:()=>({})}); await sleep(600); });
    assert.ok(button(r,"Pause walkthrough"));
    assert.match(textOf(r.root.findByProps({className:"sim-request"})), /1.50/);
    await act(async()=>{button(r,"Pause walkthrough").props.onClick();});
    assert.ok(button(r,"Resume walkthrough"));
    const before = textOf(r.root.findByProps({className:"sim-verdict-area"}));
    await act(async()=>{await sleep(1900);});
    assert.equal(textOf(r.root.findByProps({className:"sim-verdict-area"})), before);
    await act(async()=>{button(r,"Resume walkthrough").props.onClick();});
    assert.ok(button(r,"Pause walkthrough"));
    await act(async()=>{button(r,"Start over").props.onClick();});
    assert.match(textOf(r.root.findByProps({className:"sim-request"})), /1.50/);
    assert.equal(r.root.findAllByProps({className:"sim-receipt"}).length,0);
  } finally { if(r) act(()=>r.unmount()); (globalThis as any).window=previousWindow; }
});

test("reduced motion prevents automatic playback but allows a timed walkthrough", async()=>{
 const previousWindow=globalThis.window; (globalThis as any).window={matchMedia:()=>({matches:true})};
 let r!:ReactTestRenderer;
 try { await act(async()=>{r=create(<Simulator/>,{createNodeMock:()=>({})}); await sleep(650);}); assert.ok(button(r,"Play walkthrough")); assert.equal(r.root.findAllByProps({className:"sim-receipt"}).length,0);
 await act(async()=>{button(r,"Play walkthrough").props.onClick(); await sleep(100);});
 assert.ok(button(r,"Pause walkthrough"));
 assert.equal(r.root.findAllByProps({className:"sim-receipt"}).length,0); }
 finally {if(r) act(()=>r.unmount()); (globalThis as any).window=previousWindow;}
});

test("duration unit changes preserve exact seconds",()=>{
 let current="86400";
 function Input(){ const [value,setValue]=useState(current); current=value; return <DurationInput id="d" label="Duration" value={value} onChange={setValue}/>; }
 let r!:ReactTestRenderer; act(()=>{r=create(<Input/>);});
 const select=()=>r.root.findByType("select");
 assert.equal(r.root.findByType("input").props.value,"24");
 act(()=>select().props.onChange({target:{value:"86400"}}));
 assert.equal(current,"86400"); assert.equal(r.root.findByType("input").props.value,"1");
 act(()=>r.root.findByType("input").props.onChange({target:{value:"2"}}));
 assert.equal(current,"172800");
 act(()=>select().props.onChange({target:{value:"1"}}));
 assert.equal(current,"172800"); assert.equal(r.root.findByType("input").props.value,"172800");
 act(()=>r.root.findByType("input").props.onChange({target:{value:"3601"}}));
 const hour=select().findAllByType("option").find(o=>o.props.value==="3600")!;
 assert.equal(hour.props.disabled,true);
 act(()=>r.unmount());
});


test("automatic walkthrough pauses offscreen and respects an explicit pause", async()=>{
 const oldWindow=globalThis.window, oldObserver=globalThis.IntersectionObserver;
 const observers:Record<string,(entries:unknown[])=>void>={};
 (globalThis as any).window={matchMedia:()=>({matches:false})};
 (globalThis as any).IntersectionObserver=class {
  callback:(entries:unknown[])=>void;
  constructor(callback:(entries:unknown[])=>void){this.callback=callback;}
  observe(node:{name:string}) {observers[node.name]=this.callback;}
  disconnect(){}
 };
 let r!:ReactTestRenderer;
 try {
  await act(async()=>{r=create(<Simulator/>,{createNodeMock:element=>({name:element.props.className})});});
  await act(async()=>{observers["sim"]([{isIntersecting:true}]); observers["sim-head"]([{isIntersecting:true, intersectionRatio:1}]); await sleep(600);});
  assert.ok(button(r,"Pause walkthrough"));
  await act(async()=>{observers["sim"]([{isIntersecting:false}]);});
  const before=textOf(r.root.findByProps({className:"sim-verdict-area"}));
  await act(async()=>{await sleep(1900);});
  assert.equal(textOf(r.root.findByProps({className:"sim-verdict-area"})),before);
  await act(async()=>{observers["sim"]([{isIntersecting:true}]); button(r,"Pause walkthrough").props.onClick();});
  await act(async()=>{observers["sim"]([{isIntersecting:false}]); observers["sim"]([{isIntersecting:true}]); await sleep(600);});
  assert.ok(button(r,"Resume walkthrough"));
 } finally {if(r) act(()=>r.unmount()); (globalThis as any).window=oldWindow; (globalThis as any).IntersectionObserver=oldObserver;}
});


test("UTC inputs display midnight explicitly and preserve seconds",()=>{
 const draft=draftFromRules({...EXAMPLE_RULES,activeWindowStart:0n,activeWindowEnd:0n});
 const changes:Array<[string,string]>=[];
 let r!:ReactTestRenderer;
 act(()=>{r=create(<RuleInputs draft={draft} set={(key,value)=>changes.push([key,value])} symbol="USDT"/>);});
 const start=r.root.findByProps({id:"rule-activeWindowStart",type:"time"});
 const end=r.root.findByProps({id:"rule-activeWindowEnd",type:"time"});
 assert.equal(start.props.value,"00:00:00"); assert.equal(end.props.value,"00:00:00");
 act(()=>start.props.onChange({target:{value:"01:00:01"}}));
 assert.deepEqual(changes,[["activeWindowStart","3601"]]);
 act(()=>r.unmount());
});


test("activity entries label each value, including their links", () => {
  const decision = {receiptId:1n, decision:1, reasonCode:2, amount:1500000n, counterparty:"0x1234567890123456789012345678901234567890" as const, category:`0x${"00".repeat(32)}` as `0x${string}`, txHash:`0x${"11".repeat(32)}` as `0x${string}`, blockNumber:1n};
  const html = renderToStaticMarkup(<ActivityFeed decisions={[decision]} loading={false} symbol="USDT"/>);
  const labels = [...html.matchAll(/class="docket-label">([^<]+)</g)].map(match => match[1]);
  assert.deepEqual(labels, ["Receipt", "Decision", "Amount", "To", "Why", "Transaction"]);
  assert.match(html, /1.50 USDT/);
  assert.match(html, /href="\/r\/1"/);
  assert.match(html, /\/tx\/0x/);
});

test("follow-up actions are invalidated when a kept-mounted view or tab changes", () => {
  const {ActiveViewContext, useActiveNetwork} = require("../src/hooks/useActiveNetwork") as typeof import("../src/hooks/useActiveNetwork");
  let latest!: () => boolean;
  function Probe({enabled}: {enabled: boolean}) { latest = useActiveNetwork(enabled); return null; }
  let r!:ReactTestRenderer;
  const view = (active:boolean, enabled:boolean) => <ActiveViewContext.Provider value={active}><Probe enabled={enabled}/></ActiveViewContext.Provider>;
  act(() => {r = create(view(true, true));});
  const started = latest;
  assert.equal(started(), true);
  act(() => {r.update(view(false, true));});
  assert.equal(started(), false);
  act(() => {r.update(view(true, true));});
  assert.equal(started(), false);
  assert.equal(latest(), true);
  const second = latest;
  act(() => {r.update(view(true, false));});
  act(() => {r.update(view(true, true));});
  assert.equal(second(), false);
  assert.equal(latest(), true);
  const third = latest;
  act(() => r.unmount());
  assert.equal(third(), false);
});
