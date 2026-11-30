"use client";

import { useState } from "react";
import Link from "next/link";
import { ConnectWallet } from "@/components/ConnectWallet";
import { CreateMandate } from "@/components/CreateMandate";
import { MandateView } from "@/components/MandateView";
import { CONTRACTS, EXPLORER_URL } from "@/config/contracts";

const configuredDemo = process.env.NEXT_PUBLIC_DEMO_MANDATE_ID || "";
const DEMO_MANDATE_ID = /^\d{1,78}$/.test(configuredDemo) && BigInt(configuredDemo) > 0n && BigInt(configuredDemo) < 2n ** 256n
  ? BigInt(configuredDemo).toString() : undefined;

export default function Home() {
  const [view, setView] = useState<"create" | "manage">("create");

  return (
    <main className="min-h-screen max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-xl font-semibold">Lex</h1>
        <ConnectWallet />
      </div>
      <p className="text-sm text-gray-500 mb-6">
        Spending mandates for AI agents on HashKey Chain. Authorized payment decisions are checked on-chain and recorded in receipts.
      </p>

      {(DEMO_MANDATE_ID || CONTRACTS.mandate) && (
        <div className="mb-8 p-3 border rounded text-sm space-y-1">
          {DEMO_MANDATE_ID && (
            <p>
              See a mandate without a wallet: <Link href={`/m/${DEMO_MANDATE_ID}`} className="underline">mandate #{DEMO_MANDATE_ID}</Link>.
              Explore its rules, limits and decision history.
            </p>
          )}
          {CONTRACTS.mandate && (
            <p className="text-gray-500">Contract: <a href={`${EXPLORER_URL}/address/${CONTRACTS.mandate}`}
              target="_blank" rel="noopener noreferrer" className="underline font-mono text-xs break-all">{CONTRACTS.mandate}</a></p>
          )}
        </div>
      )}

      <nav className="flex gap-1 mb-6 border-b">
        <button
          onClick={() => setView("create")}
          className={`px-4 py-2 text-sm ${
            view === "create" ? "border-b-2 border-black font-medium" : "text-gray-500"
          }`}
        >
          Create
        </button>
        <button
          onClick={() => setView("manage")}
          className={`px-4 py-2 text-sm ${
            view === "manage" ? "border-b-2 border-black font-medium" : "text-gray-500"
          }`}
        >
          Manage
        </button>
      </nav>

      {view === "create" && <CreateMandate />}
      {view === "manage" && <MandateView />}
    </main>
  );
}
