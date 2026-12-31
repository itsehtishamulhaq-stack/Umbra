// Runs only on the private, throwaway instance started by storage-drill.sh.
const assert = require("node:assert/strict"),
  { Client } = require("pg"),
  Redis = require("ioredis"),
  { request, login } = require("../scripts/rehearsal.cjs");
const url = process.env.DATABASE_URL;
if (
  !url?.startsWith("postgres://sky@127.0.0.1:15432/") ||
  process.env.UMBRA_ISOLATED !== "yes"
)
  throw Error("Requires storage-drill.sh");
async function run() {
  const redis = new Redis(process.env.REDIS_URL);
  const token = await login("director"),
    path = "api/night/cache-drill";
  const cmd = (action, version, fields = {}) =>
    request(path, token, {
      action,
      version,
      key: "cache" + version,
      ...fields,
    });
  const a = new Client({ connectionString: url }),
    b = new Client({ connectionString: url });
  await Promise.all([a.connect(), b.connect()]);
  const sleep = (t) => new Promise((ok) => setTimeout(ok, t));
  const report = { reads: [] };
  async function read(label, version, at = "", offline = false) {
    const key = "umbra:v1:cache-drill:" + version;
    const cached = offline ? null : !!(await redis.exists(key));
    const t = performance.now(),
      r = await request(path + at, token),
      ms = performance.now() - t;
    assert.equal(r.version, version);
    report.reads.push({ label, key, cached, version: r.version, ms });
  }
  await cmd("plan", 0, { sites: ["Dadu"] });
  await read("cold", 1);
  await sleep(100);
  await read("warm", 1);
  await cmd("lock", 1);
  await read("after write", 2);
  await read("historical", 1, "?at=1");
  await request("api/night/other-drill", token, {
    action: "plan",
    version: 0,
    key: "other",
    sites: ["Gul"],
  });
  await a.query("BEGIN");
  await a.query("SELECT * FROM campaigns WHERE name='cache-drill' FOR UPDATE");
  await b.query("SET lock_timeout='350ms'");
  const t = performance.now();
  try {
    await b.query(
      "SELECT * FROM campaigns WHERE name='cache-drill' FOR UPDATE",
    );
    throw Error("Expected blocking");
  } catch (e) {
    assert.equal(e.code, "55P03");
    report.lock = { sqlState: e.code, waitMs: performance.now() - t };
  }
  const next = performance.now();
  await b.query("SELECT * FROM campaigns WHERE name='other-drill' FOR UPDATE");
  report.lock.otherCampaignMs = performance.now() - next;
  await a.query("ROLLBACK");
  await Promise.all([a.end(), b.end()]);
  redis.disconnect();
  require("node:fs").writeFileSync(process.env.UMBRA_STOP_FILE, "ready");
  await sleep(900);
  await read("redis stopped", 2, "", true);
  await request(path, await login("observer"), {
    action: "report",
    version: 2,
    key: "report-offline",
    revision: 1,
    kind: "MISS",
    station: "Dadu",
  });
  await cmd("seal", 3);
  await read("write without redis", 4, "", true);
  console.log(JSON.stringify(report, null, 2));
}
run().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
