import type {ReactNode} from "react";
import {NetworkProvider} from "@/hooks/useNetwork";
export default function SepoliaLayout({children}:{children:ReactNode}) {return <NetworkProvider network="sepolia">{children}</NetworkProvider>;}
