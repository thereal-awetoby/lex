import Link from "next/link";
import type { ReactNode } from "react";
import { CHAIN_ID, CONTRACTS, EXPLORER_URL } from "@/config/contracts";
const demo = process.env.NEXT_PUBLIC_DEMO_MANDATE_ID || "";
const demoId =
  /^\d{1,78}$/.test(demo) && BigInt(demo) > 0n && BigInt(demo) < 2n ** 256n
    ? BigInt(demo).toString()
    : undefined;
export function Shell({
  children,
  current,
  actions,
}: {
  children: ReactNode;
  current?: "home" | "console" | "demo";
  actions?: ReactNode;
}) {
  return (
    <div className="shell">
      <header className={`site-header container${actions ? "" : " no-actions"}`}>
        <Link href="/" className="wordmark">
          <span className="wordmark-name">Lex</span>
          <span className="wordmark-sub">Spending mandates for AI agents</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          {demoId && (
            <Link
              href={`/m/${demoId}`}
              aria-current={current === "demo" ? "page" : undefined}
            >
              Demo mandate
            </Link>
          )}
          <Link
            href="/console"
            aria-current={current === "console" ? "page" : undefined}
          >
            Console
          </Link>
          {CONTRACTS.mandate && (
            <a
              href={`${EXPLORER_URL}/address/${CONTRACTS.mandate}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Contract
            </a>
          )}
          <a
            href="https://github.com/thereal-awetoby/lex"
            target="_blank"
            rel="noopener noreferrer"
          >
            Source
          </a>
        </nav>
        {actions && <div className="site-actions">{actions}</div>}
      </header>
      <main className="page container">{children}</main>
      <footer className="site-footer">
        <div className="container site-footer-inner">
          <span>
            HashKey Chain{CHAIN_ID === 133 ? " testnet" : ""} · Chain {CHAIN_ID}
          </span>
          {CONTRACTS.mandate && (
            <a
              className="hex"
              href={`${EXPLORER_URL}/address/${CONTRACTS.mandate}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {CONTRACTS.mandate}
            </a>
          )}
        </div>
      </footer>
    </div>
  );
}
