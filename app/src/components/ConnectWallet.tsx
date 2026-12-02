"use client";

import { useEffect, useRef, useState } from "react";
import { injected, useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { useNetwork } from "@/hooks/useNetwork";
import { shortHex } from "@/lib/law";

export function ConnectWallet() {
  const net = useNetwork();
  const { address, isConnected, chain } = useAccount();
  const { connectAsync, isPending: connecting } = useConnect();
  const { disconnectAsync, isPending: disconnecting } = useDisconnect();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const onAppChain = chain?.id === net.chain.id;

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => { setCopied(false); setNote(""); setOpen(false); }, [address, chain?.id]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const connectWallet = async () => {
    setNote("");
    try {
      // Let wagmi detect the provider; checking only window.ethereum misses some wallets.
      await connectAsync({ connector: injected() });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setNote(/provider not found/i.test(message)
        ? "No browser wallet found. Install one or open this page in your wallet’s browser."
        : message || "Could not connect the wallet. Try again.");
      setOpen(true);
    }
  };
  const switchNetwork = async () => {
    setNote("");
    try { await switchChainAsync({ chainId: net.chain.id }); }
    catch (error) {
      setNote(error instanceof Error ? error.message : "Could not switch networks. Try changing the network in your wallet.");
      setOpen(true);
    }
  };
  const copyAddress = async () => {
    if (!address) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable.");
      await navigator.clipboard.writeText(address);
      setNote("");
      setCopied(true);
    } catch {
      setNote("Could not copy the address. Select and copy it manually.");
    }
  };
  const disconnectWallet = async () => {
    setNote("");
    try { await disconnectAsync(); setOpen(false); }
    catch (error) { setNote(error instanceof Error ? error.message : "Could not disconnect the wallet."); }
  };

  return (
    <div className="wallet" ref={root}>
      {!isConnected || !address ? (
        <button type="button" ref={trigger} className="wallet-button" disabled={connecting} onClick={connectWallet} aria-expanded={open} aria-controls="wallet-pop">
          <span className="wallet-dot" aria-hidden="true" />
          {connecting ? "Connecting…" : "Connect wallet"}
        </button>
      ) : !onAppChain ? (
        <div className="wallet-split">
          <button
            type="button"
            className="wallet-button is-wrong wallet-switch"
            disabled={switching}
            onClick={switchNetwork}
            title={`Switch your wallet to ${net.chain.name}`}
            aria-label={switching ? "Switching networks" : `Switch your wallet to ${net.chain.name}`}
          >
            <span className="wallet-dot" aria-hidden="true" />
            {switching ? "Switching…" : `Switch to ${net.label}`}
          </button>
          <button type="button" ref={trigger} className="wallet-menu-button is-wrong" aria-label="Wallet options" aria-expanded={open} aria-controls="wallet-pop" onClick={() => setOpen(value => !value)}>
            <Caret />
          </button>
        </div>
      ) : (
        <button type="button" ref={trigger} className="wallet-button is-on" aria-expanded={open} aria-controls="wallet-pop" onClick={() => setOpen(value => !value)} title={address}>
          <span className="wallet-dot" aria-hidden="true" />
          <span className="hex is-short">{shortHex(address)}</span>
          <Caret />
        </button>
      )}
      {open && (note || (isConnected && address)) && (
        <div className="wallet-pop" id="wallet-pop">
          {isConnected && address && <>
            <p className="small muted">{onAppChain ? `Connected on ${net.chain.name}` : `Connected on ${chain?.name || "an unknown network"}`}</p>
            <p className="hex wallet-address" aria-label={address}>{address.slice(0, 6) + " " + (address.slice(6).match(/.{1,4}/g) ?? []).join(" ")}</p>
            <div className="wallet-actions">
              <button type="button" className="link-button" onClick={copyAddress}>{copied ? "Copied" : "Copy address"}</button>
              <a href={`${net.explorerUrl}/address/${address}`} target="_blank" rel="noopener noreferrer">View on explorer</a>
              <button type="button" className="link-button" disabled={disconnecting} onClick={disconnectWallet}>{disconnecting ? "Disconnecting…" : "Disconnect"}</button>
            </div>
          </>}
          {note && <p className="error-text" role="status">{note}</p>}
        </div>
      )}
    </div>
  );
}

function Caret() {
  return <svg className="wallet-caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>;
}
