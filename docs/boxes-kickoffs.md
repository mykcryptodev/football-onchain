# Boxes: schedule missing-score refunds

The owner of the new Contests contract must load the schedule. The existing CRE oracle records scores, not kickoff times. No season is hardcoded.

1. Match each game ID to its scheduled kickoff in Unix **seconds**.
2. Before kickoff, call `setGameKickoffs(uint256[] ids, uint64[] times)` with matching arrays. Use each game ID once per batch. All grids for a game share its deadline.
3. Verify `gameKickoff(gameId)` against the schedule. Reschedule before the stored kickoff using the same call. The contract rejects past times and freezes the stored time at kickoff. A postponement after that point does not extend the deadline.

A missing kickoff disables this recovery path. After numbers are assigned, anyone can call `refundUnreportedContest(tokenIds)` for one grid at a time starting 30 days after scheduled kickoff, only if nothing has paid and the current oracle has no completed quarter, final flag, score data or score changes. A completed 0–0 blocks refunds. An unreadable oracle fails closed. A replacement oracle must preserve existing reports and provide the compatible `gameScores(uint256)` getter. For an abandoned partial game, use the separate cancellation procedure below.

If a score arrives before refunds start, normal payouts take priority. The first successful refund batch permanently switches that contest to refunds. Further batches pay current holders, not the caller. Anyone can still trigger normal winner payouts. Pre-assignment releases and the one-hour pending-request recovery are separate.

## Confirm an abandoned game after partial payouts

The oracle has no cancellation flag. Verify the official cancellation independently before using this irreversible owner action. After 30 days from the stored kickoff, the owner can call `cancelContest(contestId)` on each affected grid with assigned numbers and sold boxes. A final game, paid treasury fee, paid final quarter or existing refund mode blocks cancellation. This does not change the oracle.

Anyone can then call `distributeUnsoldShare(tokenIds)` with one grid's IDs, including all 100 in one batch. Current holders receive equal shares of the remaining pot, including the unused treasury fee. Previously paid prizes and failed-payment credits stand. Existing unsold awards are combined with the new balance and earlier per-box distributions are deducted. Repeating a batch cannot pay a share twice. Cancellation closes normal payouts and full-price refunds permanently. Boxes remain with holders. The final indivisible remainder can be swept to treasury.

A blank pregame poll (game ID only) no longer prevents automatic refund eligibility. A completed quarter, final flag, actual score data or score changes still prevent the no-report path.
