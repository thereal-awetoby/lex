# Submission draft — not yet ready

## Project

**Name:** Lex

**One-liner:** On-chain spending mandates for AI agents on HashKey Chain, with policy decisions recorded as receipts.

**Description:** Owners fund mandates and bind agents under spending rules. The SDK and MCP server let agents check or attempt payments, request exceptions, and use escrow. Authorized refused spends produce on-chain refusal receipts. Signed intents can be submitted by a gas-paying relayer.

## Required links and evidence

- App URL: **pending deployment**
- Demo video (2–4 minutes): **not recorded**; see [the recording plan](DEMO.md#5-three-minute-recording-plan-not-yet-recorded).
- Screenshots: **not captured**.
- Source: https://github.com/thereal-awetoby/lex
- Factory, Mandate, verified source and transaction links: **pending mainnet deployment and verification**; see [mainnet proofs](MAINNET_PROOFS.md).
- ALLOW, REFUSE, exception/escrow, and receipt links: **pending a live proof run**; see [receipts](RECEIPTS.md).

## Judge path once live

1. Open the app and the public mandate link; inspect the configured caps.
2. Open an ALLOW receipt and its explorer transaction.
3. Open a REFUSE receipt, compare its reason with the rules, and review an exception or escrow transaction.

Do not insert local Anvil transactions into these fields or claim them as mainnet evidence. Live HSP merchant QA calls and live QA cart issuance remain pending IP allowlisting and are outside this run's scope. The contracts have not been represented as audited.

## Social copy (draft; publish after live evidence exists)

Lex gives AI agents a bounded way to spend on HashKey Chain: owner-defined mandates, on-chain decisions, and receipts for both allowed and refused payments. Explore the demo and verified transactions: [add live link after deployment].
