# Demo

There are four ways to see Lex work: the proof run, the owner console, an agent over MCP, and the public pages. A demo video outline follows.

## 1. Proof run on a local chain

You need Foundry and Node 22. This deploys Lex to a local chain, then runs every decision type and checks each result.

```bash
anvil
```

In a second terminal:

```bash
cd contracts
git clone --depth 1 https://github.com/foundry-rs/forge-std lib/forge-std
export DEPLOYER_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
# note the Mandate address it prints

forge create src/mocks/MockERC20.sol:MockERC20 --rpc-url http://127.0.0.1:8545 \
  --private-key $DEPLOYER_PRIVATE_KEY --broadcast --constructor-args "USD Coin" USDC 6
# note the token address

cast send <TOKEN> "mint(address,uint256)" 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 100000000 \
  --rpc-url http://127.0.0.1:8545 --private-key $DEPLOYER_PRIVATE_KEY

cd .. && npm install
HSK_RPC_URL=http://127.0.0.1:8545 LEX_MANDATE_ADDRESS=<MANDATE> TOKEN_ADDRESS=<TOKEN> \
AGENT_PRIVATE_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d \
npx tsx scripts/exercise-mainnet.ts
```

These are Anvil's public test keys. Use them only on a local chain. Replace `<TOKEN>` and `<MANDATE>` with the deployed addresses (without angle brackets).

[MAINNET_PROOFS.md](MAINNET_PROOFS.md) lists each step. The same command with real keys and `https://mainnet.hsk.xyz` produces the mainnet proofs.

### Testnet with a mock token

Testnet HSK may be available from the [HashKey faucet](https://faucet.hsk.xyz/faucet); availability and limits are not guaranteed. Use dedicated test-only owner and agent keys funded with testnet HSK. This procedure is not a mainnet proof. The included `MockERC20` is **permissionlessly mintable** and has no real value; never treat it as USDT or use it in production.

From `contracts/`, with Foundry and `forge-std` installed, securely set `DEPLOYER_PRIVATE_KEY` in your shell (do not paste it into chat or commit it), then:

```bash
forge script script/Deploy.s.sol --rpc-url https://testnet.hsk.xyz --broadcast \
  --verify --verifier blockscout --verifier-url https://testnet-explorer.hskchain.net/api/
# Record the Mandate address and confirm the deployment block from its mined receipt.
forge create src/mocks/MockERC20.sol:MockERC20 --rpc-url https://testnet.hsk.xyz \
  --private-key "$DEPLOYER_PRIVATE_KEY" --broadcast --constructor-args "Lex Test Dollar" tUSD 6
cast send <TOKEN_ADDRESS> "mint(address,uint256)" <OWNER_ADDRESS> 1000000000 \
  --rpc-url https://testnet.hsk.xyz --private-key "$DEPLOYER_PRIVATE_KEY"
```

Replace the placeholders before running; the mint creates 1,000 tUSD. Arguments containing `--private-key` can be visible to other local processes, so use a secure environment or a Foundry keystore for those commands. The deployment script reads `DEPLOYER_PRIVATE_KEY` from the environment. Verification may fail after a successful broadcast; inspect the transaction before retrying and verify separately if needed.

From the repository root, set `AGENT_PRIVATE_KEY` securely, then use `HSK_RPC_URL=https://testnet.hsk.xyz`, `LEX_MANDATE_ADDRESS=<MANDATE>`, and `TOKEN_ADDRESS=<TOKEN_ADDRESS>` with `npx tsx scripts/exercise-mainnet.ts`. Its HSP cart is locally simulated, not a live merchant QA request. For the app, set `NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS`, `NEXT_PUBLIC_TESTNET_DEPLOY_BLOCK`, `NEXT_PUBLIC_TESTNET_TOKEN_ADDRESS`, and `NEXT_PUBLIC_TESTNET_TOKEN_SYMBOL=tUSD` at build time, then open `/testnet`. For MCP explicitly set `HSK_CHAIN_ID=133` as well as its testnet RPC and mandate address. RPC and explorer overrides are optional. The console checks decimals before creating a mandate, but a six-decimal response and configured label do not authenticate a token or prove safe transfers. Verify its address, implementation and behavior; fee-on-transfer, rebasing or callback tokens can violate accounting assumptions. Existing pages assume six decimals. The app currently supports chains 177 and 133, not Anvil.

## 2. Owner console

```bash
cd sdk && npm install && npm run build
cd ../app && npm install
NEXT_PUBLIC_MANDATE_ADDRESS=0x... NEXT_PUBLIC_DEPLOY_BLOCK=<block> npm run dev
```

1. Open `/console` and connect a wallet on HashKey Chain.
2. **Create:** set the caps, ceiling, cooldown and minimum tier, and choose hard law or governed. For governed mandates, set the approvers and either the number of approvals or a time delay. Add the agent address, allowlist and denylist. The form previews the numbered rules. After creation, the console offers to fund the new mandate.
3. **Manage:** load the mandate id, then **Fund**. Funding takes two transactions, approve and fund.
4. **Agents:** bind or revoke agents, edit allow/deny lists, and set counterparty tiers. **Limits:** set sub-cap, envelope, heartbeat, and guardian. **Withdraw:** return unspent funds.
5. **Activity:** decisions with links to receipts. **Exceptions:** refresh requests and approve or reject as owner/approver, or execute a delayed approved request as owner, approver or bound agent. RPC log availability and the configured deployment block determine discovery.
6. **Pause:** the owner, an approver, or the guardian can pause. Only the owner can unpause.
7. **Relay:** connect a bound agent wallet, enter recipient, six-decimal amount and category, then sign. A configured relayer submits allowed preflight results; the UI checks the transaction event and on-chain receipt. A preflight refusal is not an on-chain refusal receipt.

## 3. An agent over MCP

```bash
cd sdk && npm install && npm run build
cd ../mcp && npm install
LEX_MANDATE_ADDRESS=0x... LEX_AGENT_PRIVATE_KEY=0x... HSK_RPC_URL=https://mainnet.hsk.xyz \
npx tsx src/server.ts
```

Add it to an MCP client as a stdio server with the same command and environment. For a JSON-based client, build the SDK and install dependencies first, then replace the paths and values locally:

```json
{
  "mcpServers": {
    "lex": {
      "command": "/absolute/path/to/lex/node_modules/.bin/tsx",
      "args": ["/absolute/path/to/lex/mcp/src/server.ts"],
      "env": {
        "LEX_MANDATE_ADDRESS": "0x...",
        "LEX_AGENT_PRIVATE_KEY": "0x...",
        "HSK_CHAIN_ID": "177",
        "HSK_RPC_URL": "https://mainnet.hsk.xyz"
      }
    }
  }
}
```

Use a dedicated agent key holding only the gas it needs. The configuration contains a secret: restrict file access and never commit it. Set `HSK_CHAIN_ID` and `HSK_RPC_URL` for the selected network; MCP checks that the RPC reports the configured chain before starting. Other chain IDs require an explicit RPC. Amounts are strings in the token's smallest unit (`"2000000"` is 2 USDT or USDC.e); categories are names such as `"compute"`.

Things to ask the agent to do:

- Check a payment with `can_pay` or `can_agent_spend` (including agent-specific controls)
- Send `heartbeat` when required
- Pay within the limits with `pay`. The result is ALLOW with a receipt id
- Pay over a cap with `pay`. The result is REFUSE with the reason. The tool marks it as an error so the agent doesn't assume it paid
- On a governed mandate: `request_exception`, approve it in the console, and call `execute_exception` if the mandate uses a time delay
- `pay_escrow`, then `attest_escrow` and `release_escrow`
- Pay an HSP cart with `pay_hsp_cart`. This needs `LEX_HSP_MERCHANT_SIGNERS` set to the merchant's signer address
- Review the history with `list_receipts`

For gasless signed payments, set a dedicated, funded `RELAYER_PRIVATE_KEY` in the app and `LEX_RELAYER_URL=https://<app>/api/relay` for MCP (for testnet use `TESTNET_RELAYER_PRIVATE_KEY` and `https://<app>/testnet/api/relay`), then use `pay_via_relayer`. `GET /api/relay` reports configuration. The endpoint is unauthenticated: use an infrastructure rate limit and a small gas balance. The agent still needs gas for heartbeats when enabled.

For a single payment from the command line, use the same `LEX_MANDATE_ADDRESS`, `LEX_AGENT_PRIVATE_KEY`, `HSK_CHAIN_ID` and `HSK_RPC_URL` as the MCP server:

```bash
npm run pay -- --mandate 1 --to 0x... --amount 0.20 --category data
npm run pay -- --mandate 1 --to 0x... --amount 0.20 --category data --check
```

Amounts are whole tokens with at most six decimal places; the command checks that the mandate token reports six decimals. `--ref` accepts an exact bytes32 hex value or hashes text. The network defaults to chain 177; set `HSK_CHAIN_ID=133` for testnet, or explicitly set both `HSK_CHAIN_ID` and `HSK_RPC_URL` for another chain. A mismatch between configured and RPC chain IDs fails before sending. `--check` is advisory and sends no transaction: it can change before mining and a governed refusal may produce a different reason in the receipt. For a direct payment, the command prints the submitted hash, checks the mined event and receipt, and exits 0 for ALLOW, 2 for REFUSE, or 1 on error or an unverified outcome. An unbound agent cannot create a refusal receipt: the contract reverts. Keep the printed hash if confirmation fails or times out; inspect it before retrying. See `scripts/agent-pay.ts` for options.

## 4. Public pages

No wallet is needed. Set `NEXT_PUBLIC_DEMO_MANDATE_ID` for mainnet or `NEXT_PUBLIC_TESTNET_DEMO_MANDATE_ID` for testnet to link an existing mandate from the corresponding home page.

- `/r/:receiptId`: the decision and reason, every field, the transaction on the configured explorer (BlockScout by default), and the mandate it belongs to
- `/m/:mandateId`: the rules as numbered sections, a payment checker that calls `canSpend`, and every decision the mandate has made

## 5. Three-minute recording plan (not yet recorded)

Use a verified mainnet deployment, funded owner and agent, running app, and configured relayer. Choose USDC.e. Rehearse and have the MCP client ready; record the actual transactions, not a local simulation. If an action differs, show its real outcome.

1. **0:00–0:35 — Create and fund.** Connect the owner, create a governed mandate with a 1 USDC.e per-payment cap, 2 USDC.e absolute ceiling, one approval, and the agent bound. Load its ID. Open **Fund**, approve and wait for confirmation, then fund 3 USDC.e.
2. **0:35–1:05 — ALLOW.** Connect the agent, open **Relay**, enter a permitted recipient, 0.5 and `compute`; sign. Open the verified ALLOW receipt and transaction link.
3. **1:05–1:35 — REFUSE.** In the MCP client call `pay` for 1.5 USDC.e to the same recipient. Open the resulting REFUSE / EXCEPTION_REQUIRED receipt. The relay preflight would decline this without a receipt, so use the direct MCP payment for this step.
4. **1:35–2:15 — Exception.** Call MCP `request_exception` for 1.5, then reconnect the owner, refresh **Exceptions**, and approve. The threshold-one approval executes it. Open the resulting EXCEPTION receipt.
5. **2:15–2:50 — Verify.** Open the receipt transaction on Blockscout and the public `/m/<mandateId>` activity. Compare the receipt ID, decision and transfer. Capture screenshots of the console, receipt, and explorer.
6. **2:50–3:00 — Close.** Explain that HSP cart support is demonstrated with a simulated signed cart; live merchant QA is pending IP allowlisting. Withdraw remaining funds separately.

A relayer preflight does not guarantee an allowed result at mining. If the state changes, show the actual receipt rather than treating transaction submission as payment.

### Optional escrow segment (about 25 seconds)

Before verification and withdrawal, use the MCP client to call `pay_escrow` for 0.1 USDC.e, then `attest_escrow` and `release_escrow`; show the escrow-lock receipt and release transaction. Ensure the mandate's remaining balance and rules allow the lock. This extends the recording to about 3.5 minutes.

### Rule changes, approvers and escrow

In the console, the owner can edit the full rule tuple and review its numbered field differences. A proposal uses the **current** rule-change timelock: zero applies immediately; otherwise the proposal is queued and the owner must execute it after the deadline, or cancel it. Another on-chain proposal can replace a pending one. The editor checks for pending changes and changed rules before submitting, but that check cannot prevent races before mining. Verify the confirmed transaction and refresh. The public mandate page also shows pending changes when available.

Approvers can be added or removed by the owner, and discovered approvers are shown from event history. Agent rotation is atomic on chain and transfers the cap and window usage but clears the new agent's heartbeat. Escrow discovery uses lock events from `NEXT_PUBLIC_DEPLOY_BLOCK`; an incomplete RPC history or an incorrect deployment block can omit entries, and an RPC error is not an empty list. The owner or a bound agent attests; owner, bound agent or counterparty can release an attested leg; anyone can refund an unattested leg after its timeout. A counterparty that also has an authorized role can attest. Release does not re-evaluate rules changed after lock.

Set `NEXT_PUBLIC_APP_URL` to the public app origin for absolute social-preview URLs. The included share image is a new equivalent, not a reproduction of an externally supplied binary patch. These UI flows still require wallet and live-chain verification; no mainnet deployment or proof is implied.
