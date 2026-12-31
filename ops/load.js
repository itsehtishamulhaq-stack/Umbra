const { login, request } = require("../scripts/rehearsal.cjs"),
  os = require("node:os"),
  fs = require("node:fs");
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
async function run() {
  const token = await login("director"),
    prefix = "batch-" + Date.now(),
    seed = 241833;
  const plan = await request("api/search", token),
    rows = [],
    init = { key: "warm", version: 0, action: "plan", sites: plan.sites };
  const warm = "api/night/" + prefix + "-seed";
  await request(warm, token, init);
  for (let i = 0; i < 100; i++) await request(warm, token);
  const begin = performance.now(),
    started = new Date();
  let stoppedAt = null;
  function interrupt() {
    if (process.env.UMBRA_DRILL !== "yes") return;
    const { execFileSync } = require("node:child_process");
    if (process.env.UMBRA_NATIVE_PIPE)
      fs.writeFileSync(process.env.UMBRA_NATIVE_PIPE, "stop\n");
    else
      execFileSync("docker", ["compose", "stop", "west"], { stdio: "inherit" });
    stoppedAt = new Date();
  }
  let cursor = 0;
  await Promise.all(
    Array.from({ length: 20 }, async () => {
      while (cursor < 1000) {
        const i = cursor++,
          write = (i + seed) % 10 === 0,
          key = "decision-" + i,
          url = write ? "api/night/" + prefix + "-" + i : warm;
        if (i === 250) interrupt();
        const row = {
            i,
            write,
            key: write ? key : null,
            url,
            time: new Date(),
          },
          start = performance.now();
        try {
          const r = await fetch(base + "/" + url, {
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(8000),
            method: write ? "POST" : "GET",
            body: write ? JSON.stringify({ ...init, key }) : undefined,
          });
          const content = await r.arrayBuffer();
          row.ms = performance.now() - start;
          row.bytes = content.byteLength;
          row.status = r.status;
          row.ok = r.ok;
          row.replica = r.headers.get("x-replica");
          row.request = r.headers.get("x-request-id");
        } catch (e) {
          row.error = e.name;
          row.ms = performance.now() - start;
        }
        rows.push(row);
      }
    }),
  );
  const duration = (performance.now() - begin) / 1000,
    ended = new Date();
  for (const r of rows.filter((r) => r.write)) {
    try {
      const events = await request(r.url + "/events", token);
      r.recorded = events.filter((e) => e.key === r.key).length;
    } catch {
      r.recorded = "unknown";
    }
  }
  const reads = rows
    .filter((r) => !r.write && r.ok)
    .map((r) => r.ms)
    .sort((a, b) => a - b);
  const percentile = (p) => reads[Math.ceil(p * reads.length) - 1] ?? null;
  const summary = {
    started,
    ended,
    stoppedAt,
    duration,
    seed,
    prefix,
    cpu: os.cpus()[0].model,
    ram: os.totalmem(),
    clients: 20,
    warmup: 100,
    operations: rows.length,
    reads: reads.length,
    rps: rows.length / duration,
    p50: percentile(0.5),
    p95: percentile(0.95),
    writes: rows.filter((r) => r.write).length,
    sizeBytes: rows.reduce((a, r) => a + (r.bytes || 0), 0),
    unacknowledged: rows
      .filter((r) => r.write && !r.ok)
      .map((r) => ({ key: r.key, recorded: r.recorded })),
    errors: rows.filter((r) => !r.ok).length,
    timeouts: rows.filter((r) => r.error === "TimeoutError").length,
    conflicts: rows.filter((r) => r.status === 409).length,
    recorded: rows.filter((r) => r.recorded === 1).length,
    replicas: rows.reduce((a, r) => {
      a[r.replica] = (a[r.replica] || 0) + 1;
      return a;
    }, {}),
  };
  fs.mkdirSync("evidence", { recursive: true });
  fs.writeFileSync(
    "evidence/" +
      (process.env.UMBRA_DRILL === "yes"
        ? "interrupted"
        : process.env.UMBRA_BENCH === "yes"
          ? "healthy"
          : prefix) +
      ".json",
    JSON.stringify({ summary, rows }, null, 2),
  );
  console.log(summary);
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
