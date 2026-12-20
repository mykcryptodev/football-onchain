# Second boxes audit: job 1318

Audited commit: `60ac8a64bfbce6c854c789aa05a03223fa80fa58`.
Report: https://leftclaw.services/result/1318.html

The audit reports 0 Critical, 2 High, 2 Medium, 9 Low and 6 Informational findings. It confirms the strategy approval gate and per-contest pot cap. It did not build or run the target tests; it used separate compiled probes for the return-data finding.

## Changes under verification

- H-1/L-9: bounded payout call gas and copied return data. Failed sends accrue to `owed`; recipients can withdraw to another address. ETH gets 50,000 gas; ERC20 transfers get 100,000 gas. Unusual tokens needing more gas may require withdrawal instead.
- H-2/M-1: disable the additional post-assignment refund path. Its selector remains but always reverts. Pre-assignment releases and one-hour randomness recovery remain. This prevents selective losing-box refunds and stale sold-box divisors.
- L-1: reject a new randomness request while a previous request is pending. Reopen after an hour before retrying.
- L-2: RandomNumbers tracks the latest request per contest; superseded requests cannot assign digits after a new request.
- L-4: creation skips whole grids minted by the legacy contract during the multi-transaction upgrade. Boxes currently has sequential minting and no burn path.
- L-5: automatic randomness requests use an isolated self-call. Wrapper failure rolls back that request, not the filling purchase. The filled grid remains eligible for manual request.
- L-8: safe NFT receipts accept only mints from the Boxes collection. Plain ERC721 transfers cannot be prevented by a receiver hook.

## Deferred or accepted

- M-2: no post-assignment cancellation/residual-pot recovery is promised. A game abandoned after partial payouts can leave a residual pot locked. A safe cancellation state machine is separate product work, not a selective full-price refund.
- L-3: the optional shared randomness fund remains griefable by self-filled dust games. The upgrade does not fund it. Leave it unfunded; callers can pay the request cost. Do not enable public subsidies without per-contest eligibility and fee caps.
- L-6: oracle list/count drift remains an accepted oracle dependency; no oracle changes. A completed zero-score-change game remains an edge-case settlement limitation.
- L-7: repointing Boxes stops new legacy claims; legacy cleanup and cutover are separate from the new refund guarantee.
- I-1: no payment-token allowlist, per product decision. Token issuers can pause/blocklist; malicious token accounting cannot be made safe by transfer wrappers alone.
- I-2: oracle passthrough configuration remains to be checked against the live CRE oracle before deployment. The config is not a security boundary because direct oracle fetches are public.
- I-3: callers must account for priority fees when funding VRF. Excess is refunded; off-chain estimates are not exact quotes.
- I-4: sequencer/VRF delays can waste a request fee during recovery; pots remain protected.
- I-5: callers must select a recipient capable of managing boxes and withdrawing credit.
- I-6: up to sold-box-count minus one base units of unsold-share rounding dust can remain. No sweep privilege added for this negligible remainder.

## Release gate

Do not treat the working changes as deployed or audited. Finish regression tests, the Base fork migration test, bytecode-size checks, and review before publishing the revised commit or commissioning another audit. Do not migrate mainnet on the basis of job 1318 alone.
