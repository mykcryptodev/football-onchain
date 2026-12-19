# Boxes: schedule missing-score refunds

The owner of the new Contests contract must load the schedule. The existing CRE oracle records scores, not kickoff times. No season is hardcoded.

1. Match each game ID to its scheduled kickoff in Unix **seconds**.
2. Before kickoff, call `setGameKickoffs(uint256[] ids, uint64[] times)` with matching arrays. Use each game ID once per batch. All grids for a game share its deadline.
3. Verify `gameKickoff(gameId)` against the schedule. Reschedule before the stored kickoff using the same call. The contract rejects past times and freezes the stored time at kickoff. A postponement after that point does not extend the deadline.

A missing kickoff disables this recovery path. After numbers are assigned, anyone can call `refundUnreportedContest(tokenIds)` for one grid at a time starting 30 days after scheduled kickoff, only if nothing has paid and the current oracle has no score record or score changes. A recorded 0–0 blocks refunds. An unreadable oracle fails closed. A replacement oracle must preserve existing reports and provide the compatible `gameScores(uint256)` getter. A partial report followed by an outage requires oracle recovery, not this refund path.

If a score arrives before refunds start, normal payouts take priority. The first successful refund batch permanently switches that contest to refunds. Further batches pay current holders, not the caller. Anyone can still trigger normal winner payouts. Pre-assignment releases and the one-hour pending-request recovery are separate.
