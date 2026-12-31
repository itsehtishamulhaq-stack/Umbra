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

## Additional checks on 31 December

A second drill stopped west before warm-up. East served all 1,000 measured operations alone. Read p95 was 51.00 ms with two servers and 36.31 ms with one. Neither batch had a client error. The journal matched 100 writes in each batch. The short runs cannot establish which setup is faster. Both servers answered again after recovery. See evidence/single. Run bash ops/single-replica.sh instead of the original drill in a disposable copy with the same tools.

The rollback check ran the old server, the updated server and the old server again against the same PostgreSQL database. All three returned the same sealed version 9. See evidence/rollback.txt. To reproduce, clone the supplied Git bundle, run npm ci and npm run build, then run bash ops/local-rollback.sh on the isolated Linux setup. This checks the server code. The container image rollback still needs a hosting environment.

The production dependency audit reported three moderate findings affecting glob, minimatch and typeorm. There were zero high or critical findings. See evidence/audit.json. A container scan remains open.

The mobile form previously gave little guidance on negative times or whether a saved draft was sent. This was found during a code review. The form now explains time order and distinguishes a device draft from submission. At 390 pixels the browser test rejected an end time of -1491 after a start of -1490. It then recovered -1490 and 10 after refresh and submitted the pair. See evidence/mobile-recheck.txt. This was an automated check. There was no human participant.
