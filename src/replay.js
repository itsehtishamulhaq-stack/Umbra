// Read-only portable journal reconstruction. No server or database needed.
const { open } = require("./planner"),
  { initial, apply, validate, publication } = require("./science");
const { isDeepStrictEqual: equal } = require("node:util");
const data = JSON.parse(
  require("node:fs").readFileSync(
    process.argv[2] || "evidence/meridian-result.json",
    "utf8",
  ),
);
const { opening: o, events } = data,
  end = Number(process.argv[3] ?? events.length);
if (!Number.isSafeInteger(end) || end < 0 || end > events.length)
  throw Error("Version out of range");
const fresh = open(o.sky, o.weather, o.release);
if (!equal(JSON.parse(JSON.stringify(fresh)), o))
  throw Error("Opening discrepancy at v0");
let state = initial();
for (let i = 0; i < end; i++) {
  const { version, command, state: stored } = events[i];
  try {
    if (version !== i + 1) throw Error("Missing or reordered event");
    const payload = validate(command.action, command.payload, fresh);
    state = apply(fresh, state, { ...command, payload });
    if (!equal(JSON.parse(JSON.stringify(state)), stored))
      throw Error("State differs");
  } catch (e) {
    throw Error("First divergence at v" + (i + 1) + ": " + e.message);
  }
}
const result = publication(fresh, state);
if (end === events.length) {
  if (!equal(JSON.parse(JSON.stringify(state)), data.state))
    throw Error("Published snapshot differs at v" + end);
  if (
    data.result.verdict !== result.verdict ||
    data.result.rows.length !== result.rows.length ||
    result.rows.some(
      (r, i) =>
        r.id !== data.result.rows[i].id ||
        !Number.isFinite(data.result.rows[i].probability) ||
        Math.abs(data.result.rows[i].probability - r.probability) > 1e-9,
    )
  )
    throw Error("Published distribution differs at v" + end);
}
console.log(
  JSON.stringify(
    {
      campaign: data.campaign,
      version: end,
      verdict: result.verdict,
      rows: result.rows.map(({ id, probability }) => ({ id, probability })),
    },
    null,
    2,
  ),
);
