# Submission draft — not yet ready

## Project

**Name:** Lex

**One-liner:** On-chain spending mandates for AI agents on HashKey Chain, with policy decisions recorded as receipts.

**Description:** Owners fund mandates and bind agents under spending rules. The SDK and MCP server let agents check or attempt payments, request exceptions, and use escrow. Authorized refused spends produce on-chain refusal receipts. Signed intents can be submitted by a gas-paying relayer.

## Required links and evidence

- App URL: https://lex-two-zeta.vercel.app/testnet — **testnet currently unconfigured**; configure and recheck before submission.
- Demo video (2–4 minutes): **not recorded**; see [the recording plan](DEMO.md#5-three-minute-recording-plan-not-yet-recorded).
- Screenshots: **not captured**.
- Source: https://github.com/thereal-awetoby/lex
- Testnet factory and Mandate: [reported deployment](TESTNET_PROOFS.md#network-and-deployment). The explorer API currently reports both addresses unverified, contrary to the supplied factory verification claim. Mainnet deployment and verification remain **pending**; see [mainnet proofs](MAINNET_PROOFS.md).
- Testnet: [reported ALLOW, REFUSE, exception and escrow results](TESTNET_PROOFS.md#results); selected logs checked, remaining outcomes require independent verification. The explorer timestamp conflicts with the session date, and hosted receipt pages are currently unconfigured. Mainnet evidence remains **pending**.

## Judge path once live

1. Once configured, open [testnet mandate 1](https://lex-two-zeta.vercel.app/testnet/m/1) and inspect the caps.
2. Open ALLOW receipt 1 and its explorer transaction.
3. Open REFUSE receipt 2, compare its reason with the rules, and review exception receipt 14 or escrow receipt 6.

Do not insert local Anvil transactions into these fields or claim them as mainnet evidence. Live HSP merchant QA calls and live QA cart issuance remain pending IP allowlisting and are outside this run's scope. The contracts have not been represented as audited.

## Social copy (draft; publish after live evidence exists)

Lex gives AI agents a bounded way to spend on HashKey Chain: owner-defined mandates, on-chain decisions, and receipts for both allowed and refused payments. [Add the hosted demo link after configuration and evidence checks.]
