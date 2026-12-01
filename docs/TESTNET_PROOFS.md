# Testnet Proofs

The following proof-run details and links were supplied for HashKey Chain testnet (chain 133). They are not mainnet evidence. Selected explorer records were checked, but the complete run has not been independently replayed or verified here.

**Availability and date caveats:** The hosted app currently reports “Testnet is not configured” for the supplied mandate and receipt links. Configure its testnet deployment and rebuild before relying on those pages. The explorer reports `2026-12-01` for the sampled refusal transaction, later than the session date of 2026-11-25; confirm the chain timestamp and run date independently before relying on them. The explorer's transaction-detail page may show placeholder data: use its API or the actual chain to check transactions and logs.

## Network and deployment

- Chain: HashKey Chain Testnet, ID 133
- RPC: https://testnet.hsk.xyz
- Explorer: https://testnet-explorer.hskchain.net
- Intended app: https://lex-two-zeta.vercel.app/testnet (currently unconfigured)

| Contract | Address | Source status |
|----------|---------|---------------|
| MandateFactory | [`0x78C3B4F92bCD449Ad0320621D3c1c50C26C5B1f1`](https://testnet-explorer.hskchain.net/address/0x78C3B4F92bCD449Ad0320621D3c1c50C26C5B1f1) | Reported verified in supplied patch; [explorer API](https://testnet-explorer.hskchain.net/api/v2/addresses/0x78C3B4F92bCD449Ad0320621D3c1c50C26C5B1f1) reports unverified |
| Mandate | [`0xFB98Fc7086780fe5D4Fdc56dD35c7fBF2e56d162`](https://testnet-explorer.hskchain.net/address/0xFB98Fc7086780fe5D4Fdc56dD35c7fBF2e56d162) | Verification pending; sampled explorer API reports unverified |
| tUSD | [`0x6A98C2c0f96D14C11D43eBDEED4e5Bd5e3fdB3A5`](https://testnet-explorer.hskchain.net/address/0x6A98C2c0f96D14C11D43eBDEED4e5Bd5e3fdB3A5) | Reported test-only 6-decimal MockERC20, public mint; not real money |

The reported log-scan start block is 36476445, the chain head before deployment rather than its receipt block. The explorer lists the factory creation at block 36476452 and identifies the factory as the Mandate creator. The factory deploys the Mandate in its constructor. The supplied patch reports factory source verification, but the explorer API currently returns `is_verified: false` for both addresses; verify the status before claiming either source is verified. Factory source verification would not by itself establish direct verification of the Mandate address.

## Reported run

The supplied record says `script/Deploy.s.sol` deployed the factory and Mandate, followed by a 6-decimal MockERC20 named tUSD and a 1,000 tUSD mint to the owner. It describes running `scripts/exercise-mainnet.ts` with `HSK_RPC_URL=https://testnet.hsk.xyz`, `TOKEN_ADDRESS` set to tUSD, and `APP_URL=https://lex-two-zeta.vercel.app/testnet`. The HSP cart in this exercise is locally simulated, not issued by HashKey's live merchant QA service. No live merchant QA call is claimed. [MAINNET_PROOFS.md](MAINNET_PROOFS.md#what-the-proof-run-does) describes the exercise.

The explorer's [sample transaction API](https://testnet-explorer.hskchain.net/api/v2/transactions/0x8fd8843dac7403f6470b34dab56388575f7c20aca4fd389881e4229085454d01) reports success for a call to the stated Mandate. Its [raw logs](https://testnet-explorer.hskchain.net/api/v2/transactions/0x8fd8843dac7403f6470b34dab56388575f7c20aca4fd389881e4229085454d01/logs), interpreted using this repository's `SpendDecision` ABI, indicate mandate 1, receipt 2, REFUSE / OVER_TX_CAP, amount 1.5. The [exception transaction logs](https://testnet-explorer.hskchain.net/api/v2/transactions/0x1e7214fc0ee228811a6e77aa6695dac1f3cd2667081770b057cdd0a0ce782b3f/logs) indicate mandate 2, receipt 14, EXCEPTION / OK. Other outcomes below are transcribed from the supplied record, not individually verified.

## Results

Reported chain 133 run dated 2026-12-01 (see timestamp caveat above).

Mandate: `0xFB98Fc7086780fe5D4Fdc56dD35c7fBF2e56d162`; owner: `0x33AE53Ea67E19dF328606dfEe2c1F741b7F90BDF`; agent: `0x9b89a8a404A6D61e17f37D892Ed03bc3b11B2274`.

| Step | Decision | Reason | Receipt | Tx |
|------|----------|--------|---------|----|
| Create hard-law mandate #1: 1 per payment, 5 per 24h, ceiling 2 | - | - | | [0xb3796977…](https://testnet-explorer.hskchain.net/tx/0xb3796977cf0d4d35887ce692c104c565fad324968187a38604eb97a108b6f04d) |
| Fund mandate #1 with 3 tUSD | - | - | | [0x0ba1ead1…](https://testnet-explorer.hskchain.net/tx/0x0ba1ead16b67e2a46c14bec77a0646db8f14c3416fbd5f0d98d212a83e90d4dc) |
| Agent pays 0.5 | ALLOW | OK | [#1](https://lex-two-zeta.vercel.app/testnet/r/1) | [0x0504635a…](https://testnet-explorer.hskchain.net/tx/0x0504635a5ac5334fbd8843f16059c8b24f8229e3346f3856aed3c7ee40496ae2) |
| Agent pays 1.5, over the per-payment cap | REFUSE | OVER_TX_CAP | [#2](https://lex-two-zeta.vercel.app/testnet/r/2) | [0x8fd8843d…](https://testnet-explorer.hskchain.net/tx/0x8fd8843dac7403f6470b34dab56388575f7c20aca4fd389881e4229085454d01) |
| Agent pays a denylisted address | REFUSE | DENYLISTED | [#3](https://lex-two-zeta.vercel.app/testnet/r/3) | [0x7b222ec5…](https://testnet-explorer.hskchain.net/tx/0x7b222ec59c18a2d61730e597d81d850e126192b11a0f1e4e231e33cb1ed4f486) |
| Owner pauses the mandate | - | - | | [0xadb19de0…](https://testnet-explorer.hskchain.net/tx/0xadb19de0660ed05c81f7d11fb68ee0c823ede99b859b6bad66bcee84192628ac) |
| Agent pays while paused | REFUSE | PAUSED | [#4](https://lex-two-zeta.vercel.app/testnet/r/4) | [0xb1ce9c16…](https://testnet-explorer.hskchain.net/tx/0xb1ce9c161535bfc411883ac55251f57981bb1b11504941a6223d84317d89b457) |
| Owner unpauses | - | - | | [0xcc7dc177…](https://testnet-explorer.hskchain.net/tx/0xcc7dc177547d0a466512880a319475373ae67fb47124aecda45df963b36320c4) |
| Agent tries to lock 1.5 in escrow, over the per-payment cap | REFUSE | OVER_TX_CAP | [#5](https://lex-two-zeta.vercel.app/testnet/r/5) | [0xf1b27d44…](https://testnet-explorer.hskchain.net/tx/0xf1b27d4448588c00f705807d220d637072ea192001715ebed59dee760f57ce38) |
| Agent locks 0.5 in escrow #1 | ALLOW | OK | [#6](https://lex-two-zeta.vercel.app/testnet/r/6) | [0x7b774ec4…](https://testnet-explorer.hskchain.net/tx/0x7b774ec45eb864082736f9ad6ae457801b9741c1d00dbfdf0608b0508906f96c) |
| Agent attests delivery | - | - | | [0x94faea1b…](https://testnet-explorer.hskchain.net/tx/0x94faea1b71d4e7cc890981c9b18804aa79c9ac75f75f8aad95ff44878fcc9d79) |
| Escrow released to the counterparty | - | - | | [0xc9c2bd65…](https://testnet-explorer.hskchain.net/tx/0xc9c2bd650828661680664b6fad5061b0c3fd2cf3c8c153e6ae82a0dfb4029452) |
| Agent pays simulated HSP cart lex-exercise-1796139697673 (0.25) | ALLOW | OK | [#7](https://lex-two-zeta.vercel.app/testnet/r/7) | [0xcdc7e42a…](https://testnet-explorer.hskchain.net/tx/0xcdc7e42a9ec0a85e2261bd88b6bceb64eda7b523e15f6c9816027840adffdd5a) |
| Owner sets agent sub-cap to 1.5 | - | - | | [0xb9207fa4…](https://testnet-explorer.hskchain.net/tx/0xb9207fa45cf12edd09cf1dd1ef8eacf0fc211f3e9dcf70e151fd8b4d07fe2b5d) |
| Agent exceeds sub-cap | REFUSE | OVER_AGENT_CAP | [#8](https://lex-two-zeta.vercel.app/testnet/r/8) | [0x3ff1152a…](https://testnet-explorer.hskchain.net/tx/0x3ff1152add0bebf6cc05efd1f694908e4283dbd819a7730b7060d8ede3c4697e) |
| Owner removes sub-cap | - | - | | [0x71e4331b…](https://testnet-explorer.hskchain.net/tx/0x71e4331b37d583948e4479966d609e9562e6219d685b5af3d92eae3828bc41a8) |
| Owner sets data envelope to 0.3 | - | - | | [0x3cc01632…](https://testnet-explorer.hskchain.net/tx/0x3cc016322f0e9d6c127b7cbb5d486190b6117c0cb7c46600959f32cbe6a7a9fb) |
| Agent exceeds envelope | REFUSE | ENVELOPE_EXCEEDED | [#9](https://lex-two-zeta.vercel.app/testnet/r/9) | [0x84c7739f…](https://testnet-explorer.hskchain.net/tx/0x84c7739f833178878d9a65961db8627221f8a42eb1205d4913a08eaef95d3e68) |
| Owner removes envelope | - | - | | [0x164c4c0e…](https://testnet-explorer.hskchain.net/tx/0x164c4c0e92308268d76aa2f882fd8afd2005efb4d174166263b33f049ce9c6d9) |
| Owner requires heartbeat | - | - | | [0x8c5c7845…](https://testnet-explorer.hskchain.net/tx/0x8c5c7845fede56b414fcd50077f184f581092c0f5e61d537b708b99b31152a69) |
| Agent pays without heartbeat | REFUSE | AGENT_HEARTBEAT_STALE | [#10](https://lex-two-zeta.vercel.app/testnet/r/10) | [0x4d262e3b…](https://testnet-explorer.hskchain.net/tx/0x4d262e3bc7162ee59761939ae9afd0f013006b04e7066a40dfdbd1a2dbc67bd9) |
| Agent sends heartbeat | - | - | | [0xbd453179…](https://testnet-explorer.hskchain.net/tx/0xbd453179c4e3ac4169d81c8ad5bfe7e24448d0ffd2869e89b9088478a31fe2d1) |
| Agent pays after heartbeat | ALLOW | OK | [#11](https://lex-two-zeta.vercel.app/testnet/r/11) | [0x4cbc1b2a…](https://testnet-explorer.hskchain.net/tx/0x4cbc1b2ab3a09887a9f0eb0d38ab7fe967a78c3ae289c756a99c0ecb5b3e6fa7) |
| Owner disables heartbeat | - | - | | [0x78424790…](https://testnet-explorer.hskchain.net/tx/0x78424790dd0fd68edcffb347d88910472fa0d8086bee62e91e223bd2c8a8f320) |
| Relayer submits signed intent | ALLOW | OK | [#12](https://lex-two-zeta.vercel.app/testnet/r/12) | [0xcb6c2743…](https://testnet-explorer.hskchain.net/tx/0xcb6c274370ffc77a638aedf67c1a622daee4ef5dfb25f3bbb1efd820d6b83e5e) |
| Replay dry run | REFUSE | INTENT_USED | | |
| Create governed mandate #2: exceptions need 1 approval | - | - | | [0xac3f6792…](https://testnet-explorer.hskchain.net/tx/0xac3f67921067f5e3265d77e39c39b21724ecd65d18e2cd9df7d241335e2f2c12) |
| Fund mandate #2 with 2 tUSD | - | - | | [0x98b11ba2…](https://testnet-explorer.hskchain.net/tx/0x98b11ba27571835aa74229d1d926cfaa35de2f9aecc3ff7780d2048404935fc3) |
| Agent pays 1.5, over the per-payment cap | REFUSE | EXCEPTION_REQUIRED | [#13](https://lex-two-zeta.vercel.app/testnet/r/13) | [0x6b333fbc…](https://testnet-explorer.hskchain.net/tx/0x6b333fbc8b6aa62bf4ea1b026a1eafc93586eceaf3b4abd6331fd27b96c3303f) |
| Agent requests exception #1 | - | - | | [0x41521958…](https://testnet-explorer.hskchain.net/tx/0x41521958a9a0e010da9a42be46abf91f8644c9defcb4d8fbf574303e53fc0b49) |
| Owner approves; the exception pays out | EXCEPTION | OK | [#14](https://lex-two-zeta.vercel.app/testnet/r/14) | [0x1e7214fc…](https://testnet-explorer.hskchain.net/tx/0x1e7214fc0ee228811a6e77aa6695dac1f3cd2667081770b057cdd0a0ce782b3f) |
| Owner withdraws 1.45 from #1 | - | - | | [0x82c186f8…](https://testnet-explorer.hskchain.net/tx/0x82c186f8f5aaf445bb9c3ab23a558eab016d2c8317f93e577ae2daa0cae8dc80) |
| Owner withdraws 0.5 from #2 | - | - | | [0x79e33e97…](https://testnet-explorer.hskchain.net/tx/0x79e33e978f3597aa759c8d7d374ed2c5673a92899be7f41cd7f193d6b54ce336) |

## Verify independently

- On chain 133, call `getReceipt(id)` on the specified Mandate and compare the decision, reason, amount and policy hash with the transaction's `SpendDecision` log.
- Compare transaction status and logs on the explorer API or a trusted RPC; a successful transaction alone does not prove an allowed payment.
- Restore app availability with the testnet Mandate address, log-scan start block, RPC and demo mandate ID at build time. See [the demo guide](DEMO.md).
