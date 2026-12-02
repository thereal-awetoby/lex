"use client";
import Link from "next/link";
import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { LIVE_NETWORKS, pathOn } from "@/config/contracts";
import { useNetwork } from "@/hooks/useNetwork";
export function Shell({
  children,
  current,
  actions,
}: {
  children: ReactNode;
  current?: "home" | "console" | "demo";
  actions?: ReactNode;
}) {
  const net = useNetwork();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const demoId = net.demoMandateId?.toString();
  const switchTo = current === "console" ? "/console" : "/";
  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className={`site-header container${actions ? "" : " no-actions"}`} onKeyDown={event => {
        if (event.key === "Escape" && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); }
      }}>
        <Link href={pathOn(net, "/")} className="wordmark">
          <Image className="wordmark-mark" src="/brand/lex-mark.svg" alt="" width={26} height={35} priority />
          <span className="wordmark-name">Lex</span>
          <span className="wordmark-sub">Spending mandates for AI agents</span>
        </Link>
        <div className="mobile-nav-toggle">
          <button ref={menuButton} type="button" className="menu-button" aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => setMenuOpen(open => !open)}>
            <span>Menu</span>
            <svg aria-hidden="true" className="menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              {menuOpen ? <path d="M5 5l14 14M19 5 5 19" /> : <path d="M4 8h16M4 16h16" />}
            </svg>
          </button>
        </div>
        <nav id="main-navigation" className={`site-nav${menuOpen ? " is-open" : ""}`} aria-label="Main" onClick={event => { if ((event.target as HTMLElement).closest("a")) setMenuOpen(false); }}>
          {demoId && (
            <Link
              href={pathOn(net, `/m/${demoId}`)}
              aria-current={current === "demo" ? "page" : undefined}
            >
              Demo mandate
            </Link>
          )}
          <Link
            href={pathOn(net, "/console")}
            aria-current={current === "console" ? "page" : undefined}
          >
            Console
          </Link>
          {net.mandate && (
            <a
              href={`${net.explorerUrl}/address/${net.mandate}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Contract
            </a>
          )}
          {LIVE_NETWORKS.length > 1 ? <span className="net-switch" role="group" aria-label="Network">{LIVE_NETWORKS.map(n=><Link key={n.key} href={pathOn(n, switchTo)} aria-current={n.key === net.key ? "true" : undefined}>{n.label}</Link>)}</span> : LIVE_NETWORKS.length === 1 && LIVE_NETWORKS[0].key !== net.key ? <Link className="net-tag" href={pathOn(LIVE_NETWORKS[0], switchTo)}>Go to {LIVE_NETWORKS[0].label}</Link> : net.key === "testnet" && <span className="net-tag">Testnet</span>}
          <a
            href="https://github.com/thereal-awetoby/lex"
            target="_blank"
            rel="noopener noreferrer"
          >
            Source
          </a>
          <p className="mobile-network-context">Network <span>{net.label}</span></p>
        </nav>
        {actions && <div className="site-actions">{actions}</div>}
      </header>
      <main id="main-content" className="page container" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <div className="container site-footer-inner">
          <span>
            HashKey Chain{net.chainId === 133 ? " testnet" : ""} · Chain {net.chainId}
          </span>
          {net.mandate && (
            <a
              className="hex"
              href={`${net.explorerUrl}/address/${net.mandate}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {net.mandate}
            </a>
          )}
        </div>
      </footer>
    </div>
  );
}
