const isAddress = (v) => /^0x[0-9a-fA-F]{40}$/.test(v || "") && !/^0x0{40}$/i.test(v);
const legacyTestnet = process.env.NEXT_PUBLIC_CHAIN_ID === "133";
const mainnet = !legacyTestnet && isAddress(process.env.NEXT_PUBLIC_MANDATE_ADDRESS);
const testnet = isAddress(process.env.NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS) || (legacyTestnet && isAddress(process.env.NEXT_PUBLIC_MANDATE_ADDRESS));
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => { config.resolve.fallback = { fs: false, net: false, tls: false }; return config; },
  async redirects() {
    if (!mainnet && testnet) {
      const redirects = [
        {source:"/", destination:"/testnet", permanent:false},
        // A mandate query parameter is network-specific, so do not carry it across networks.
        {source:"/console", missing:[{type:"query",key:"m"}], destination:"/testnet/console", permanent:false},
      ];
      return redirects;
    }
    return [];
  },
};
module.exports = nextConfig;
