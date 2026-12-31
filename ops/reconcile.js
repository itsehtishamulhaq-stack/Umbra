const fs = require("node:fs"),
  check = require("node:assert/strict");
const read = (name) => fs.readFileSync("evidence/" + name, "utf8").trim(),
  json = (name) => JSON.parse(read(name + ".json"));
const lines = (name) =>
  read(name + ".ndjson")
    .split("\n")
    .map((v) => JSON.parse(v));
const journal = read("journal.csv")
  .split("\n")
  .slice(1)
  .map((line) => {
    const [campaign, key, version, actor, request, time] = line.split(",");
    return { campaign, key, version, actor, request, time };
  });
const logs = new Map(lines("requests").map((r) => [r.request, r]));
const report = {};
for (const name of ["healthy", "interrupted"]) {
  const { summary: s, rows } = json(name);
  const writes = rows.filter((r) => r.write);
  const events = journal.filter(
    (e) =>
      e.campaign.startsWith(s.prefix + "-") && !e.campaign.endsWith("-seed"),
  );
  const matched = writes.filter(
    (r) =>
      events.filter(
        (e) =>
          e.key === r.key &&
          "api/night/" + e.campaign === r.url &&
          e.version === "1",
      ).length === 1,
  );
  const duration = rows
    .filter((r) => !r.write && r.ok)
    .map((r) => r.ms)
    .sort((a, b) => a - b);
  const trace = matched.find((r) => logs.has(r.request));
  report[name] = {
    operations: rows.length,
    uniqueWrites: new Set(writes.map((r) => r.key)).size,
    committed: events.length,
    matched: matched.length,
    unacknowledged: writes.filter((r) => !r.ok),
    unmatched: writes.filter((r) => !matched.includes(r)),
    p95: duration[Math.ceil(0.95 * duration.length) - 1],
    sample: {
      client: trace,
      log: logs.get(trace?.request),
      event: events.find((e) => e.key === trace?.key),
    },
  };
  check.equal(report[name].p95, s.p95);
  check.equal(rows.length, 1000);
  check.equal(matched.length, 100);
  check.equal(events.length, 100);
}
report.after = lines("after-recovery").map((a) => a.instance);
check.equal(new Set(report.after).size, 2);
check.ok(
  json("outage-alert").data.alerts.some(
    (a) => a.labels.alertname === "RedundancyLost" && a.state === "firing",
  ),
);
check.ok(
  !json("recovered-alerts").data.alerts.some(
    (a) => a.labels.alertname === "RedundancyLost",
  ),
);
fs.writeFileSync(
  "evidence/reconciliation.json",
  JSON.stringify(report, null, 2),
);
