# Engineering work record • 241833-r2
Ehtisham Ul Haq · BSCS-5A · 31 December 2026

Starter identity, SHA-256 of the supplied ZIP
46a55ba59d104c9b621d53a939b8fc4fc8def664d1fb59caba43f60132a6f7c6

The submitted source replaces the starter internals. It retains the supplied data, setup and generation tools, HTTP contracts and rehearsal. Use the manifest to identify the exact replacement tree. The original archive is the baseline.

## Work and acceptance

See [the local board](project/BOARD.md) for the five tasks, dependencies, acceptance checks and supporting files. The starter is commit 8e16534. Commit 337cfbd preserves the first submission. Commit 71884cc adds the recovery drill. The 241833-r2 tag records the split services and results. The ZIP includes project/commits.txt and project/Umbra.bundle.

A task is complete after the implementation passes the stated checks, an independent reviewer approves it, and the same image is deployed and checked for recovery. The local evidence includes [browser tests](evidence/browser.txt), [unit tests](evidence/unit.tap), [database checks](evidence/storage.json) and the [incident record](evidence/incident.txt).

## Decisions and self-review

1. A common visibility threshold requires a zone maximum. Treating same-zone instruments as independent overstated the value of redundancy. Revisit only if the weather agreement changes. The two-zone catalogue shows the effect.
2. Row locking plus a unique insertion handles races across processes. A local queue alone cannot order two servers. Reconsider if lock waits exceed the three-second limit.
3. Versioned cache keys keep live and historical reads separate. There is one database head lookup per read. Reconsider if measured database latency dominates.
4. The starter included tangencies, added clock corrections and could accept skipped revisions. The replacement explicitly excludes tangency, subtracts clock and enforces exact increments. See tests/science.test.js. The observed H4 values agree with the supplied independent estimates.
5. A local browser check showed sign-in returning to the default campaign. The corrected route uses the saved destination. evidence/viewport.txt records the same named campaign across three roles. This was automated, not an independent human usability session.

## AI use and remaining work

AI assisted with code, test design, local test runs, screenshots and report drafting. The scripts used the supplied data and checked the two expected Meridian probabilities. The local branch and PR text are available for review. No external approval, GitHub board activity, hosted build or image promotion is claimed.

The browser test covered draft recovery at 390 pixels. A separate usability session with a new operator remains open. Ask the operator to recover a negative HIT draft after a refresh. Record the difficulty, change the form if needed and repeat the task.
