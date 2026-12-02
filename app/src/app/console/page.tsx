"use client";
import { useEffect, useState } from "react";
import { ConnectWallet } from "@/components/ConnectWallet";
import { CreateMandate } from "@/components/CreateMandate";
import { MandateView } from "@/components/MandateView";
import { useNetwork } from "@/hooks/useNetwork";
import { Shell } from "@/components/Shell";
import { ActiveViewContext } from "@/hooks/useActiveNetwork";
export default function ConsolePage() {
  const net = useNetwork();
  const [view, setView] = useState<"create" | "manage">("create");
  const [openId, setOpenId] = useState<bigint>();
  const [openTab, setOpenTab] = useState<"overview" | "fund">("overview");
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("m");
    if (m && /^\d{1,78}$/.test(m) && BigInt(m) > 0n && BigInt(m) < 2n ** 256n) {
      setOpenId(BigInt(m));
      setView("manage");
    }
  }, []);
  return (
    <Shell current="console" actions={<ConnectWallet />}>
      {!net.mandate ? <div className="message"><h1 className="h2">{net.label} is not configured</h1><p>No Mandate contract is configured on this network.</p></div> : <>
      <div className="console-head">
        <div className="hero-copy">
          <h1 className="title">Console</h1>
          <p className="lead">
            Create a mandate for your agent, or open one to fund it, change its
            limits and review its decisions.
          </p>
        </div>
        <div className="segmented" role="group" aria-label="Console">
          <button
            aria-pressed={view === "create"}
            onClick={() => setView("create")}
          >
            New mandate
          </button>
          <button
            aria-pressed={view === "manage"}
            onClick={() => setView("manage")}
          >
            Open a mandate
          </button>
        </div>
      </div>
      <div hidden={view !== "create"}>
        <ActiveViewContext.Provider value={view === "create"}><CreateMandate
          onCreated={(id) => {
            setOpenId(id);
            setOpenTab("fund");
            setView("manage");
          }}
        /></ActiveViewContext.Provider>
      </div>
      <div hidden={view !== "manage"}>
        <ActiveViewContext.Provider value={view === "manage"}><MandateView
          key={openId?.toString() ?? "none"}
          initialId={openId}
          initialTab={openTab}
        /></ActiveViewContext.Provider>
      </div>
      </>}
    </Shell>
  );
}
