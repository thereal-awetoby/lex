import { ETH_SEPOLIA, HSK_MAINNET, HSK_TESTNET } from "@lex/sdk";
import { getAddress, isAddress, zeroAddress, type Chain } from "viem";
import { parseExtraToken } from "../lib/extraToken";

export type NetworkKey = "mainnet" | "testnet" | "sepolia";
export interface Network {
  key: NetworkKey; label: string; chainId: number; chain: Chain; rpcUrl: string; explorerUrl: string;
  mandate: `0x${string}`; deployBlock: bigint; demoMandateId?: bigint;
  tokens: {USDT?:`0x${string}`;USDC_E?:`0x${string}`;EXTRA?:{address:`0x${string}`;symbol:string}};
  extraTokenError?: string; base: string;
}
const legacyChain = process.env.NEXT_PUBLIC_CHAIN_ID || "177";
if (legacyChain !== "177" && legacyChain !== "133") throw new Error("NEXT_PUBLIC_CHAIN_ID must be 177 or 133");
const legacyTestnet = legacyChain === "133";
if (legacyTestnet && process.env.NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS && process.env.NEXT_PUBLIC_MANDATE_ADDRESS && process.env.NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS.toLowerCase() !== process.env.NEXT_PUBLIC_MANDATE_ADDRESS.toLowerCase()) throw new Error("Conflicting legacy and testnet mandate addresses. Remove NEXT_PUBLIC_CHAIN_ID and migrate settings explicitly.");
const address = (v?: string): `0x${string}` => {
  if (!v) return "" as `0x${string}`;
  if (!isAddress(v) || v.toLowerCase() === zeroAddress) throw new Error("Configured mandate address must be a valid nonzero address.");
  return getAddress(v);
};
const block = (v?: string) => {if (!v) return 0n; if (!/^\d{1,78}$/.test(v) || BigInt(v) >= 2n**256n) throw new Error("Invalid deployment block."); return BigInt(v);};
const id = (v?: string) => v && /^\d{1,78}$/.test(v) && BigInt(v)>0n && BigInt(v)<2n**256n ? BigInt(v) : undefined;
const HSK_CURRENCY = {name:"HSK",symbol:"HSK",decimals:18} as const;
const META = {
  mainnet:{source:HSK_MAINNET,label:"Mainnet",base:"",testnet:false,currency:HSK_CURRENCY,explorerName:"Blockscout"},
  testnet:{source:HSK_TESTNET,label:"Testnet",base:"/testnet",testnet:true,currency:HSK_CURRENCY,explorerName:"Blockscout"},
  sepolia:{source:ETH_SEPOLIA,label:"Sepolia",base:"/sepolia",testnet:true,currency:{name:"Ether",symbol:"ETH",decimals:18},explorerName:"Etherscan"},
} as const;
const build = (key:NetworkKey, mandateValue:string|undefined, deployBlock:string|undefined, demo:string|undefined, token:string|undefined, symbol:string|undefined, rpc:string|undefined, explorer:string|undefined): Network => {
  const meta = META[key], source = meta.source;
  const rpcUrl=rpc || source.rpcUrl, explorerUrl=explorer || source.explorerUrl;
  const t = source.tokens as {USDT?:`0x${string}`;USDC_E?:`0x${string}`;USDC?:`0x${string}`};
  const builtin = t.USDT && t.USDC_E ? {USDT:t.USDT,USDC_E:t.USDC_E} : {};
  const extra=parseExtraToken(token || t.USDC, symbol || (token ? undefined : t.USDC ? "USDC" : undefined), builtin);
  const chain:Chain={id:source.id,name:source.name,nativeCurrency:meta.currency,rpcUrls:{default:{http:[rpcUrl]}},blockExplorers:{default:{name:meta.explorerName,url:explorerUrl}},testnet:meta.testnet};
  return {key,label:meta.label,chainId:source.id,chain,rpcUrl,explorerUrl,mandate:address(mandateValue),deployBlock:block(deployBlock),demoMandateId:id(demo),tokens:{...builtin,EXTRA:extra.token},extraTokenError:extra.error,base:meta.base};
};
// Legacy NEXT_PUBLIC_CHAIN_ID=133 assigns the old unprefixed settings to testnet only.
// Set it to 177 or remove it when configuring two networks.
export const NETWORKS:Record<NetworkKey,Network> = {
 mainnet:build("mainnet",legacyTestnet ? undefined : process.env.NEXT_PUBLIC_MANDATE_ADDRESS,legacyTestnet ? undefined : process.env.NEXT_PUBLIC_DEPLOY_BLOCK,legacyTestnet ? undefined : process.env.NEXT_PUBLIC_DEMO_MANDATE_ID,legacyTestnet ? undefined : process.env.NEXT_PUBLIC_TOKEN_ADDRESS,legacyTestnet ? undefined : process.env.NEXT_PUBLIC_TOKEN_SYMBOL,legacyTestnet ? undefined : process.env.NEXT_PUBLIC_HSK_RPC_URL,legacyTestnet ? undefined : process.env.NEXT_PUBLIC_EXPLORER_URL),
 testnet:build("testnet",process.env.NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS || (legacyTestnet ? process.env.NEXT_PUBLIC_MANDATE_ADDRESS : undefined),process.env.NEXT_PUBLIC_TESTNET_DEPLOY_BLOCK || (legacyTestnet ? process.env.NEXT_PUBLIC_DEPLOY_BLOCK : undefined),process.env.NEXT_PUBLIC_TESTNET_DEMO_MANDATE_ID || (legacyTestnet ? process.env.NEXT_PUBLIC_DEMO_MANDATE_ID : undefined),process.env.NEXT_PUBLIC_TESTNET_TOKEN_ADDRESS || (legacyTestnet ? process.env.NEXT_PUBLIC_TOKEN_ADDRESS : undefined),process.env.NEXT_PUBLIC_TESTNET_TOKEN_SYMBOL || (legacyTestnet ? process.env.NEXT_PUBLIC_TOKEN_SYMBOL : undefined),process.env.NEXT_PUBLIC_TESTNET_RPC_URL || (legacyTestnet ? process.env.NEXT_PUBLIC_HSK_RPC_URL : undefined),process.env.NEXT_PUBLIC_TESTNET_EXPLORER_URL || (legacyTestnet ? process.env.NEXT_PUBLIC_EXPLORER_URL : undefined)),
 sepolia:build("sepolia",process.env.NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS,process.env.NEXT_PUBLIC_SEPOLIA_DEPLOY_BLOCK,process.env.NEXT_PUBLIC_SEPOLIA_DEMO_MANDATE_ID,process.env.NEXT_PUBLIC_SEPOLIA_TOKEN_ADDRESS,process.env.NEXT_PUBLIC_SEPOLIA_TOKEN_SYMBOL,process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL,process.env.NEXT_PUBLIC_SEPOLIA_EXPLORER_URL),
};
export const LIVE_NETWORKS = Object.values(NETWORKS).filter(n=>Boolean(n.mandate));
export function pathOn(net:Network, path:string) {return path === "/" ? net.base || "/" : `${net.base}${path}`;}
