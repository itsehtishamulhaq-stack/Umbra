# Umbra work board

Local record for 31 December 2026. The project owner is Ehtisham Ul Haq.

## U1 Choose a network within budget

Implemented. Independent review pending.

Depends on Supplied catalogue and weather archive.

Enumerate the feasible sets, apply a common visibility threshold per zone and show pair deltas without modifying saved state.

[Supporting file](../evidence/plans.json)

## U2 Recover an interrupted observation

Verified locally. Independent review pending.

Depends on U1.

Persist one decision per command key and return the original response when the actor resends it. Reject overlapping version changes.

[Supporting file](../evidence/integration.tap)

## U3 Reproduce Meridian offline

Verified locally. Independent review pending.

Depends on U2.

Use only the first four decisions for the early verdict and nine for the final verdict. Restore to an independent instance and replay both.

[Supporting file](../evidence/restore-result.json)

## U4 Keep recording decisions after one replica fails

Ready for review. Request independent review before merging.

Depends on U2, U3.

After 100 warm reads per run, issue 1000 operations on 20 clients, measure read p95 below 500 ms with under 1% unexpected failures in the healthy run, interrupt a replica and reconcile every key. Verify both replicas after recovery.

[Supporting file](../evidence/reconciliation.json)

## U5 Approve and promote the tested image

Pending. Not performed.

Depends on U4 and a private GitHub remote.

Retain an external review, successful Actions checks, release digest, approved promotion, and tested rollback.

[Supporting file](../OPERATIONS.md)
