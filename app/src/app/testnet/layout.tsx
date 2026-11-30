import type {ReactNode} from "react";
import {NetworkProvider} from "@/hooks/useNetwork";
export default function TestnetLayout({children}:{children:ReactNode}) {return <NetworkProvider network="testnet">{children}</NetworkProvider>;}
