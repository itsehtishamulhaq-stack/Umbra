# Engineering work record • 241833-r1
Ehtisham Ul Haq · BSCS-5A · 31 December 2026

Starter identity, SHA-256 of the supplied ZIP
46a55ba59d104c9b621d53a939b8fc4fc8def664d1fb59caba43f60132a6f7c6

The submitted source replaces the starter internals. It retains the supplied data, setup and generation tools, HTTP contracts and rehearsal. Use the manifest to identify the exact replacement tree. The original archive is the baseline.

|Board item|Owner|Acceptance|Depends on|State|
|---|---|---|---|---|
|U1 Director plans|241833|Budget feasible and zone-aware optimum|Catalogue|Implemented, independent tests supplied|
|U2 Observer reports|241833|Contiguous revisions and safe retry|U1|Local form inspected, replica check pending|
|U3 Analyst publishes|241833|Reproduce v4 and v9 from inputs|U2|Offline calculations recorded|
|U4 Operations|241833|Two replicas recover with matching keys|U2|Deployment and load checks pending|

Done requires working code, passing independent checks, review, deployment of the same digest and recovery evidence. No board transition, human review or Git history was fabricated.

## Decisions and self-review

1. A common visibility threshold requires a zone maximum. Treating same-zone instruments as independent overstated the value of redundancy. Revisit only if the weather agreement changes. The two-zone catalogue shows the effect.
2. Row locking plus a unique insertion handles races across processes. A local queue alone cannot order two servers. Reconsider if lock waits exceed the three-second limit.
3. Versioned cache keys keep live and historical reads separate. There is one database head lookup per read. Reconsider if measured database latency dominates.
4. The starter included tangencies, added clock corrections and could accept skipped revisions. The replacement explicitly excludes tangency, subtracts clock and enforces exact increments. See tests/science.test.js. The observed H4 values agree with the supplied independent estimates.
5. A local browser check showed sign-in returning to the default campaign. The corrected route uses the saved destination. evidence/viewport.txt records the same named campaign across three roles. This was automated, not an independent human usability session.

AI assisted with code, test design, screenshots and report drafting. The archive contains local browser and offline scientific evidence only. Human usability task pending: ask a new operator to recover a negative HIT draft, record their difficulty, revise the form and repeat. Actual PR, commit, check-run, image digest, approval and recovery references remain unavailable.
