"use client";
import {createContext,useContext,type ReactNode} from "react";
import {NETWORKS,type Network,type NetworkKey} from "@/config/contracts";
const NetworkContext=createContext<Network>(NETWORKS.mainnet);
export function NetworkProvider({network,children}:{network:NetworkKey;children:ReactNode}) {return <NetworkContext.Provider value={NETWORKS[network]}>{children}</NetworkContext.Provider>;}
export function useNetwork(){return useContext(NetworkContext);}

/** Examples use USDT on HashKey and the configured token on Sepolia. */
export function useExampleUnit(){const net=useNetwork();return net.key === "sepolia" ? net.tokens.EXTRA?.symbol ?? "tokens" : "USDT";}
