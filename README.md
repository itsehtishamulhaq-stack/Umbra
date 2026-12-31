# Umbra • The Night a Star Disappeared

Ehtisham Ul Haq · 241833 · BSCS-5A · CS 301 L · Air University Islamabad
Release candidate 241833-r2. Read Umbra-241833.pdf for the scientific report.

## Start the two servers

Use Node.js 24. Extract the ZIP and open two terminals in the project folder containing package.json. Install dependencies once with npm ci.

In the first terminal start the NestJS backend.

    npm run backend

Check http://127.0.0.1:3000/health. Keep this terminal open. The API runs on port 3000.

In the second terminal start the React frontend.

    npm run frontend

Open http://127.0.0.1:5173 in a browser. The web folder contains the frontend. The src folder contains the API and scientific code. Vite forwards /service requests to port 3000. Use separate browser profiles for different operators. Stop each process with Ctrl+C in its own terminal.

The local usernames are director, observer and analyst. Add -local to a username to get its local password. This loopback profile uses Node SQLite in umbra-241833.sqlite. Start only one backend per SQLite file. Use the PostgreSQL setup below for multiple API processes.

For compiled files run npm run build once. Then run npm run start:backend and npm run start:frontend in separate terminals. npm start runs the API alone.

## Walkthrough

1. Choose a new campaign in the header. In Planning, select Preview optimum, Save plan, then Lock saved plan. Saving the plan does not automatically lock it. Alternatively select the five Meridian stations manually.
2. Open the same campaign in Observation as observer. Enter a local report for every deployed site. Reload after entering an incomplete HIT to recover it. Retry Safely retains the original key. The director can seal from Observation.
3. Open Reconstruction as analyst. Select any journal version or change the URL to /campaigns/NAME/reconstruct?version=4. Use the comparison selector, Export evidence and Print / Export Publication. Reset disk previews before printing.
4. To run the prescribed field exercise automatically, leave the server running. In another terminal run npm run field. Open the printed campaign name. Replay with npm run replay -- exports/NAME.json 4 or omit 4 for the sealed state.

## Offline reproduction

    npm run train
    npm run evaluate
    npm run meridian
    npm run debate
    npm run replay -- evidence/meridian-result.json 4
    npm run replay

The supplied sky, nights and Meridian files are the source of record. The generator in scripts/generate.cjs recreates the reference archive and sky with seed 301 and overwrites those inputs. Use only in a disposable copy. To try a panel change, edit data/sky.json, for example budget 14 to 15, rerun training for the calibration groups, restart the service and use a fresh campaign. The scenario uses clock, centre, hypotheses and the archive's id. The model requires finite cloud and humidity percentages and nonnegative wind. Log weights use raw prior weights because normalisation cancels the shared scale.

The offline report uses the same scientific core with no operational writes. Its event keys are deterministic examples. A service export additionally carries authenticated identities, request IDs and server timestamps. For a prefix, retain the opening plus commands through the requested version. The replay utility also checks the included snapshot at each step. Regenerate derived predictions and posteriors from the captured inputs. Keep journal, campaign row, keys and original responses for reliable retries after restart.

## API and state ownership

POST /login accepts name and password. The signed subject is the role. Use Authorization Bearer TOKEN. GET /api/sky, /api/search?exclude=Bannu, /api/compare?extra=1 and /api/score?sites=Bannu,Dadu preserve the starter planning routes. GET /api/night/NAME accepts optional at. Append /events or /review?omit=Gul. POST to /api/night/NAME with key, version and one action from data/meridian.json. Bad input returns 400, invalid session 401, unauthorised role 403, stale state or conflict 409. Database unavailability returns 503.

GET /campaigns/NAME?version=N returns a snapshot including the opening and publication. Suffixes /events, /export and /preview?omit=Gul provide history, analyst export and sensitivity. POST /search with exclude array or /score with ids array uses the campaign opening. The additional POST /events accepts the internal action and payload. Import ops/Umbra.postman_collection.json in Postman, set base, role, password and an unused campaign in a private environment. Run sign-in first. Never export tokens.

Context owns the JWT session, contrast mode and notices. Redux owns coordinated snapshots and the manual selection. useRemoteLifecycle uses four-second polling for current views, and no polling for historical views. Polling costs repeated GETs but requires no connection affinity. sessionStorage isolates tokens per tab. Role and campaign names scope local work. Explicit logout clears the role's local drafts. A failed acknowledgement is not a rejection. Retry the same command before entering another.

## Assessed service

Install Docker Compose v2. The following commands generate private random credentials once and start the stack.

    node scripts/setup.cjs
    docker compose up -d --build --wait
    docker compose ps

NGINX fronts a separate frontend process and two API replicas. Use http://127.0.0.1:8080 and the role passwords in .env. Use http://127.0.0.1:3100 for Grafana and http://127.0.0.1:9090 for Prometheus. Set BASE_URL to http://127.0.0.1:8080 in the second terminal. In PowerShell use $env:BASE_URL="http://127.0.0.1:8080". In Bash use export BASE_URL=http://127.0.0.1:8080.

    node --env-file=.env scripts/rehearsal.cjs
    node --env-file=.env scripts/field.cjs
    node --env-file=.env ops/load.js

The migration container runs before either API. The second migration adds journal protection and an index without rewriting existing rows. Legacy tables from an older deployment are not imported automatically. Use a fresh PostgreSQL volume. See OPERATIONS.md for failure drills.

## Verification commands

    npm run check
    npm test
    npm run integration
    npx playwright install chromium
    npm run browser

Integration and browser commands need a running server. For Compose run node --env-file=.env --test tests/system.js and node --env-file=.env node_modules/@playwright/test/cli.js test tests/console.spec.js with both BASE_URL and WEB_URL set to http://127.0.0.1:8080. Use isolated test campaigns. Unit tests use independent values, a seeded bit-mask enumeration and 1e-9 tolerance for floating scores. Identifier sets and revision numbers require exact agreement.

## Project records

Read WORK-RECORD.md and project/BOARD.md for status. The ZIP includes a local Git bundle. To inspect the branch without publishing anything run git clone -b feature/U4-recovery project/Umbra.bundle ../Umbra-review. See project/GITHUB.md for the optional publishing steps.
