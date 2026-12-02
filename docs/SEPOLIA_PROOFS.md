# Ethereum Sepolia proofs

## Network

- Chain: Ethereum Sepolia, ID 11155111; gas: Sepolia ETH.
- Explorer: https://sepolia.etherscan.io
- Default token: Circle's test USDC `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`, 6 decimals. Test tokens have no monetary value.
- No Sepolia deployment or proof run has been recorded yet.

## Deployed contracts

| Contract | Address | Deployment transaction | Source verified |
|----------|---------|------------------------|-----------------|
| MandateFactory | Not recorded | Not recorded | Not recorded |
| Mandate | Not recorded | Not recorded | Not recorded |

Deployment block: Not recorded.

## Deploy and verify

From `contracts`, with Foundry and `lib/forge-std` installed. Use a trusted RPC; verify the RPC reports chain 11155111 before broadcasting. Keep private keys out of logs and shell history.

```bash
read -rs -p 'Deployer private key: ' DEPLOYER_PRIVATE_KEY; echo; export DEPLOYER_PRIVATE_KEY
export SEPOLIA_RPC_URL='https://your-sepolia-rpc.example'
# Supply your Etherscan API key through your secret store or a secure prompt.
forge script script/Deploy.s.sol --rpc-url "$SEPOLIA_RPC_URL" --broadcast \
  --verify --verifier etherscan --chain sepolia --etherscan-api-key "$ETHERSCAN_API_KEY"
```

If needed, verify the child Mandate contract separately with `forge verify-contract` using the correct constructor settings and compiler version. Check the deployment receipts and verification status on Etherscan. The script's printed start block is the observed head before broadcast, **not** the mined block; use the receipt block (or an earlier block) for `NEXT_PUBLIC_SEPOLIA_DEPLOY_BLOCK`.

## Proof run

Fund the owner with at least 5 test USDC from [Circle's faucet](https://faucet.circle.com/) and fund owner, agent, and optional relayer with Sepolia ETH. Confirm the chain, token and contract address before running: the exercise sends transactions. The HSP-cart step is locally signed and illustrative, not a live HSP service proof.

```bash
read -rs -p 'Owner private key: ' DEPLOYER_PRIVATE_KEY; echo
read -rs -p 'Agent private key: ' AGENT_PRIVATE_KEY; echo
export DEPLOYER_PRIVATE_KEY AGENT_PRIVATE_KEY
export HSK_CHAIN_ID=11155111
export HSK_RPC_URL="$SEPOLIA_RPC_URL"
export LEX_MANDATE_ADDRESS='0x...' # deployed Sepolia Mandate address
# Optional APP_URL should be the origin of an app configured with that same Mandate.
PROOFS_FILE=docs/SEPOLIA_PROOFS.md npm run exercise
```

The exercise checks the selected chain and canonical Sepolia genesis hash reported by the RPC, defaults to Circle USDC, checks token decimals and only updates the results section after every decision matches. These checks do not authenticate an RPC: a malicious provider can lie, and a fork can share the genesis hash. Use a trusted provider and independently verify results on Etherscan. Do not use a real key in example commands or commit secrets.

## Results

No Sepolia proof has been recorded yet.

## Verify

- Read `getReceipt(id)` from the deployed Mandate or open `/sepolia/r/:id` in a correctly configured app.
- Review transactions at https://sepolia.etherscan.io.
- Open a mandate at `/sepolia/m/:id`; history depends on the configured start block and RPC log availability.
