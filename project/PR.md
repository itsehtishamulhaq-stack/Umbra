# Keep Umbra available during a replica failure

The React console runs separately from both NestJS servers. The local frontend forwards requests under /service. NGINX routes the deployed console and API to separate services. The changes also cover versioned reads, failure recovery and database restore.

## Checks

The local run passed 36 unit tests, one integration test and three browser journeys. Both measured batches completed with all 100 decisions recorded once per batch. See evidence/incident.txt and evidence/reconciliation.json for the timings and journal checks.

## Review requested

Please check the proxy routing for campaign links, retry behaviour during an outage and the restored Meridian results. Reproduce with the steps in OPERATIONS.md. The Docker pipeline and independent review still need to run.
