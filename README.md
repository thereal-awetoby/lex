# Lex

[![ci](https://github.com/thereal-awetoby/lex/actions/workflows/ci.yml/badge.svg)](https://github.com/thereal-awetoby/lex/actions/workflows/ci.yml)

Spending mandates for AI agents on HashKey Chain.

An owner funds a mandate with a token such as USDC.e or USDT and binds one or more agent keys to it. Agents can make payments from the mandate contract under the owner's rules. Authorized spend attempts that fail a policy check produce on-chain refusal receipts.

Payments settle through ERC-20 transfers. The SDK also checks HSP (HashKey Settlement Protocol) Cart Mandates and pays them through the same `spend` path.

## Deployment status and three-minute judge path

A testnet deployment and proof run were supplied for HashKey Chain testnet (chain 133), with Mandate [`0xFB98Fc7086780fe5D4Fdc56dD35c7fBF2e56d162`](https://testnet-explorer.hskchain.net/address/0xFB98Fc7086780fe5D4Fdc56dD35c7fBF2e56d162). Selected explorer transaction logs match the supplied record; see [testnet proofs](docs/TESTNET_PROOFS.md) for the complete reported run, verification limitations and a timestamp discrepancy. The explorer currently reports both the factory and Mandate as unverified.

The intended [hosted testnet demo](https://lex-two-zeta.vercel.app/testnet) currently reports that testnet is not configured. Configure the app before relying on the mandate or receipt pages. No mainnet deployment or proof has been recorded; see [mainnet proofs](docs/MAINNET_PROOFS.md). Do not treat local Anvil results as live evidence.

Once the hosted demo is configured:

1. Open [demo mandate 1](https://lex-two-zeta.vercel.app/testnet/m/1) (no wallet required) and review its rules and activity.
2. Open [receipt 2](https://lex-two-zeta.vercel.app/testnet/r/2), compare its reason and section with the mandate, and inspect its explorer transaction. The seal is decorative and derived from the receipt's policy hash.
3. Use the payment checker to test an amount without sending a transaction, then compare with the [reported testnet proof run](docs/TESTNET_PROOFS.md#results).
4. With a testnet wallet, create a mandate at `/testnet/console`. Funding requires a 6-decimal token; the reported tUSD is a publicly mintable mock with no real value.

## How enforcement works

Funds sit in the Mandate contract, not in the agent's wallet. Funds can leave through these paths:

| Path | Who calls | Checked against |
|------|-----------|-----------------|
| `spend` | bound agent | spend rules |
| `executeSpendIntent` | relayer or other submitter | signed agent intent and spend rules |
| approved exception | owner, approvers, or a bound agent when executing a delayed exception | paused status, denylist, absolute ceiling, envelope, agent binding, sub-cap, heartbeat, balance |
| escrow release | owner, counterparty or bound agent, after payer-side attestation | spend rules are checked when the escrow is locked |
| `withdraw` | owner | unspent mandate balance; sent to owner |

Exception execution can override the other spend rules, including the minimum counterparty tier. Escrow release does not re-check rules changed after the lock.

## Rules

Each mandate stores:

- Per-payment cap
- Rolling window cap (default 24h)
- Per-counterparty cap and per-category cap, per window
- Cooldown between payments
- Active hours (UTC, can wrap midnight)
- Allowlist and denylist
- Minimum counterparty tier (owner assigns tiers per counterparty)
- Absolute ceiling: the largest single payment possible, even through an exception
- Rule changes can be timelocked; the owner can update lists and tiers independently

`canSpend(mandateId, amount, counterparty, category)` is a free view call that returns whether the rules allow a payment and a reason code. It does not check whether a caller is a bound agent. `reasonCodeString(code)` returns an on-chain code name.

Additional controls include per-agent rolling sub-caps, category envelopes, a heartbeat policy, and a pause-only guardian. `canAgentSpend` includes agent binding, sub-cap, and heartbeat; `canSpendBatch` checks each item independently. `canExecuteIntent` checks a signed EIP-712 intent, including its signer, nonce, and deadline. A queued rule change emits `RuleChangeQueued` and can be read via `getPendingRuleChange`. Intents use the `LexMandate` version `1` domain and are bound to the chain and contract. A valid intent consumes its nonce even if policy refuses it.

A category is chosen by the agent, so an envelope cannot prevent a compromised agent from using a different category. Sub-caps, envelopes, lists, tiers, and heartbeat policies are not included in `policyHash` and are not covered by the rules timelock.

| Role | Powers |
|------|--------|
| Owner | Set rules and limits, fund, withdraw, bind or rotate agents, unpause |
| Agent | Pay, sign intents, request exceptions, heartbeat, attest escrow delivery |
| Approver | Approve or reject exceptions, pause |
| Guardian | Pause only |
| Relayer | Submit a signed intent and pay its gas |

## Exceptions

- **Hard law:** no exceptions.
- **Governed:** an agent can request an exception. It executes after the configured approval threshold, or after one approval plus a configured time delay, or on the owner's approval if neither is set. Paused status, denylist, absolute ceiling, envelope, agent binding, sub-cap, heartbeat and balance are checked again at execution time.

The app can relay signed intents at `POST /api/relay` (mainnet) and `POST /testnet/api/relay` (testnet). Configure `TESTNET_RELAYER_PRIVATE_KEY` and optionally `TESTNET_RELAY_MANDATE_IDS` independently for testnet. Set a dedicated `RELAYER_PRIVATE_KEY` and optionally `RELAY_MANDATE_IDS`, and configure `LEX_RELAYER_URL` for the MCP server. Set `HSK_CHAIN_ID=133` and the matching `HSK_RPC_URL` for MCP testnet use. The relayer dry-runs each intent, but policy may change before mining; always check the returned on-chain `decision` and `paid` fields, not just `relayed`. MCP independently verifies a claimed payment against the configured chain. The endpoint is unauthenticated and has no built-in rate limit: restrict it at the infrastructure layer and keep only limited gas on the relayer key. A gasless agent still needs another means of sending heartbeats if its mandate requires them.

## Receipts

An authorized `spend` that reaches the policy check writes a receipt for an allowed or refused decision. A paused mandate records `REFUSE / PAUSED`. Executed exceptions and escrow locks also write receipts. Calls can still revert, for example on authorization or token transfer failure; a refused escrow lock writes a refusal receipt and locks nothing.

Receipt, exception and escrow IDs are unique across mandates within one Mandate contract. A receipt includes a hash of the `Rules` struct, not the separately managed allowlist, denylist or counterparty tiers.

Public pages, no wallet needed:

- `/r/:receiptId`: receipt details, transaction and relayer when found
- `/m/:mandateId`: rules, agent limits, envelopes, guardian, a `canSpend` payment checker, and decision activity

## Escrow

`payWithEscrow` locks funds for a counterparty under the same spend rules as a direct payment.

- The owner or a bound agent can attest delivery. A counterparty that also holds one of these roles can attest its own escrow.
- An attested escrow can be released to the counterparty.
- An unattested escrow can be refunded to the mandate after its timeout; it cannot be refunded before then.

## HSP

- **Paying:** `payHspCart` checks the cart hash, ES256K signature against a supplied signer, expiry, chain and token, then pays through `spend`. An explicit unverified mode exists for testing. The MCP server restricts signer selection to an operator-configured trusted list.
- **Selling:** `HspMerchant` signs Cart Mandates, creates orders through the HSP merchant API, checks payment status, and verifies webhooks. Integration with the merchant API has not been verified here.

See [docs/HSP.md](docs/HSP.md).

## Components

```
contracts/   Solidity 0.8.24, Foundry. Mandate.sol, MandateFactory.sol, tests
  test/      Mandate.t.sol, MandateLimitsIntent.t.sol, MandateAgentCap.t.sol, MandateEnvelopesIntent.t.sol
sdk/         TypeScript SDK (viem): Lex client and HSP helpers
mcp/         MCP server for agents to check payments, spend, request exceptions and use escrow
app/         Next.js owner console, public pages and intent relayer
scripts/     agent payment command and proof exercise
docs/        threat model, HSP, SDK, receipts, demo, mainnet and testnet proofs
```

MCP tools: `get_mandate`, `can_pay`, `can_agent_spend`, `heartbeat`, `pay`, `pay_via_relayer`, `pay_hsp_cart`, `request_exception`, `execute_exception`, `pay_escrow`, `attest_escrow`, `release_escrow`, `get_receipt`, `list_receipts`, `get_exception`, `get_escrow`.

## Network

| | Mainnet | Testnet |
|---|---|---|
| Chain ID | 177 | 133 |
| RPC | https://mainnet.hsk.xyz | https://testnet.hsk.xyz |
| Explorer | https://hsk.blockscout.com | https://testnet-explorer.hskchain.net |
| USDC.e / USDC | `0x054ed45810DbBAb8B27668922D110669c9D88D0a` | `0x8FE3cB719Ee4410E236Cd6b72ab1fCDC06eF53c6` |
| USDT | `0xf1b50ed67a9e2cc94ad3c477779e2d4cbfff9029` | `0x372325443233fEbaC1F6998aC750276468c83CC6` |

[docs/MAINNET_PROOFS.md](docs/MAINNET_PROOFS.md) describes how to generate proofs; its deployment and transaction tables have not been filled in. The [reported testnet run](docs/TESTNET_PROOFS.md), [submission draft](docs/SUBMISSION.md) and [three-minute recording plan](docs/DEMO.md#5-three-minute-recording-plan-not-yet-recorded) identify evidence and remaining work.

## Run it

```bash
# contracts
cd contracts
git clone --depth 1 https://github.com/foundry-rs/forge-std lib/forge-std
forge test -vvv

# deploy and verify (configure the key locally; never share it)
export DEPLOYER_PRIVATE_KEY=0x...
forge script script/Deploy.s.sol --rpc-url https://mainnet.hsk.xyz --broadcast \
  --verify --verifier blockscout --verifier-url https://hsk.blockscout.com/api/

# sdk, then app
cd ../sdk && npm install && npm run build
cd ../app && npm install && npm run dev

# mcp server
cd ../mcp && npm install
LEX_MANDATE_ADDRESS=0x... LEX_AGENT_PRIVATE_KEY=0x... npx tsx src/server.ts
```

From the repository root, `npm run deploy` **broadcasts to HashKey mainnet and requests Blockscout verification**; it is not a dry run. Set `DEPLOYER_PRIVATE_KEY` securely and review the command before use. For other networks or custom RPCs, use the explicit Foundry command with the appropriate RPC and verifier rather than `npm run deploy`.

For a single agent payment or a read-only preflight, see [the demo guide](docs/DEMO.md#3-an-agent-over-mcp).

Environment variables are listed in `.env.example`. The app serves mainnet at `/`, testnet at `/testnet`, and Ethereum Sepolia at `/sepolia`, with independent addresses, deployment blocks, token options, RPCs and explorers; see `.env.example`. Empty RPC/explorer overrides use each network’s defaults. CI builds and tests the contracts and SDK, tests app funding sequencing, type-checks MCP, builds the app, and runs the proof exercise on local Anvil.

### Ethereum Sepolia

Lex supports Ethereum Sepolia (chain 11155111, gas in Sepolia ETH) using the same contracts, with Circle's test USDC (`0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`) as the default token. This is a test network; no Sepolia deployment or proof run is claimed here.

1. Fund the owner, agent and optional relayer with Sepolia ETH and obtain test USDC from [Circle's faucet](https://faucet.circle.com/) for Ethereum Sepolia.
2. Deploy the existing contracts and run the proof exercise using the commands in [the Sepolia runbook](docs/SEPOLIA_PROOFS.md). Confirm chain, contract and token before signing or broadcasting.
3. Set `NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS`, `NEXT_PUBLIC_SEPOLIA_DEPLOY_BLOCK`, and preferably `NEXT_PUBLIC_SEPOLIA_RPC_URL`, then rebuild. Optional `NEXT_PUBLIC_DEFAULT_NETWORK=sepolia` selects it at `/` when mainnet is not configured. Its relayer uses the separate `SEPOLIA_RELAYER_PRIVATE_KEY` and `SEPOLIA_RELAY_MANDATE_IDS` settings. Never put private keys in public variables.
4. MCP and `npm run pay` use `HSK_CHAIN_ID=11155111` and optionally `HSK_RPC_URL`. The legacy app variable `NEXT_PUBLIC_CHAIN_ID` must remain 177 or 133, not 11155111.

HSP merchant carts are HashKey-specific; Sepolia proof scripts use a locally signed illustrative cart, not a live HSP merchant integration.

## MCP server

From the repository root, after `npm install` and `npm run build:sdk`:

```bash
LEX_MANDATE_ADDRESS=0x... LEX_AGENT_PRIVATE_KEY=0x... npx tsx mcp/src/server.ts
```

| Variable | Purpose |
|----------|---------|
| `LEX_MANDATE_ADDRESS` | Mandate contract address |
| `LEX_AGENT_PRIVATE_KEY` | Agent key for signing or on-chain writes; omit for read-only use |
| `HSK_CHAIN_ID`, `HSK_RPC_URL` | Select mainnet (177, default), testnet (133), Sepolia (11155111), or an explicit local chain with its RPC; startup rejects a chain mismatch |
| `LEX_RELAYER_URL` | App relayer endpoint for `pay_via_relayer` |
| `LEX_HSP_MERCHANT_SIGNERS` | Comma-separated trusted merchant signer addresses for `pay_hsp_cart` |
| `LEX_HSP_ALLOW_UNVERIFIED` | `true` permits unverified merchant carts for testing only |

An agent using the relayer still needs a way to send heartbeats when required. Never commit keys. See [the MCP client example](docs/DEMO.md#3-an-agent-over-mcp) and [SDK guide](docs/SDK.md).

## Host the app

The app uses the local SDK, which must be built first. For example, on a host such as Vercel with the root directory set to `app` and access to files outside that root enabled:

| Setting | Command |
|---------|---------|
| Install | `cd .. && npm ci` |
| Build | `cd ../sdk && npm run build && cd ../app && npm run build` |

Set `NEXT_PUBLIC_MANDATE_ADDRESS` and `NEXT_PUBLIC_DEPLOY_BLOCK` for mainnet, and `NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS` and `NEXT_PUBLIC_TESTNET_DEPLOY_BLOCK` for testnet. An optional `NEXT_PUBLIC_TOKEN_ADDRESS` and `NEXT_PUBLIC_TOKEN_SYMBOL` add a configured token on that chain; the console checks that it reports six decimals before creation, but does not verify its identity or token behavior. The deploy script prints an initial log-scan starting block; check the mined receipt and chain before publishing. `NEXT_PUBLIC_DEMO_MANDATE_ID` and `NEXT_PUBLIC_TESTNET_DEMO_MANDATE_ID` optionally link existing mandates on their respective home pages. Testnet equivalents use the `NEXT_PUBLIC_TESTNET_` prefix (see `.env.example`). Set `NEXT_PUBLIC_HSK_RPC_URL` and `NEXT_PUBLIC_EXPLORER_URL` only when overriding the selected network's defaults.

`RELAYER_PRIVATE_KEY` and `TESTNET_RELAYER_PRIVATE_KEY` are optional and **server-side only**; unset disables the respective relayer. Use a dedicated key with a small gas balance. `RELAY_MANDATE_IDS` and `TESTNET_RELAY_MANDATE_IDS` independently restrict served mandates. The endpoint has no built-in authentication or rate limit; protect it at the infrastructure layer. Never use a `NEXT_PUBLIC_` variable for a private key.

## Docs

- [Threat model](docs/THREAT-MODEL.md)
- [HSP](docs/HSP.md)
- [SDK](docs/SDK.md)
- [Receipts](docs/RECEIPTS.md)
- [Demo](docs/DEMO.md)
- [Mainnet proofs](docs/MAINNET_PROOFS.md)
- [Testnet proofs](docs/TESTNET_PROOFS.md)
- [Ethereum Sepolia proofs](docs/SEPOLIA_PROOFS.md)

## License

MIT

The console includes rule-change proposals, approver management, agent rotation, and escrow actions; see [the demo guide](docs/DEMO.md) for authorization, timelock and event-history limitations. Set `NEXT_PUBLIC_APP_URL` to the public deployment origin for social sharing previews. Live mainnet proof artifacts remain pending; see [mainnet proofs](docs/MAINNET_PROOFS.md).

### Migrating an existing testnet app

For a former `NEXT_PUBLIC_CHAIN_ID=133` installation, the old unprefixed public settings and relay key remain assigned to testnet only. Move them to their `NEXT_PUBLIC_TESTNET_` / `TESTNET_` equivalents and remove `NEXT_PUBLIC_CHAIN_ID` before configuring mainnet; rebuild the app after changing public variables. Existing `/m/:id`, `/r/:id` and console mandate links are not redirected across networks: update them to `/testnet/...` explicitly. A disabled network displays an unconfigured message; its relay reports disabled on GET and returns 503 on POST rather than redirecting to HTML. A testnet-only deployment redirects the generic home and empty console to testnet. The two unauthenticated relayers require independent infrastructure access controls and rate limits.
