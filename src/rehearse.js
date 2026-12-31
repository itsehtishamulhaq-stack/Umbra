const { open, compare } = require("./planner");
const { initial, apply, validate, publication, infer } = require("./science");
const fs = require("node:fs");
const opening = open(
  require("../data/sky.json"),
  require("../data/model.json"),
  "241833-r1",
);
const actions = require("../data/meridian.json").map((c) => [
  c.action === "plan" ? "SAVE" : c.action.toUpperCase(),
  c.action === "plan"
    ? { ids: c.sites }
    : c.action === "report"
      ? {
          site: c.station,
          kind: c.kind,
          revision: c.revision,
          ...(c.kind === "HIT" ? { first: c.start, last: c.end } : {}),
        }
      : {},
]);
let state = initial(),
  events = [],
  early;
for (const [action, p] of actions) {
  const command = {
    actor: action === "REPORT" ? "observer" : "director",
    key: "meridian-" + (state.version + 1),
    version: state.version,
    action,
    payload: validate(action, p, opening),
  };
  state = apply(opening, state, command);
  events.push({ version: state.version, command, state });
  if (state.version === 4) early = infer(opening, state);
}
const result = publication(opening, state);
const data = {
  source: "Supplied Meridian log, offline calculation, no server writes",
  campaign: "meridian",
  opening,
  events,
  state,
  result,
  early,
  allCloud: infer(opening, state, "*"),
};
fs.mkdirSync("evidence", { recursive: true });
fs.writeFileSync(
  "evidence/meridian-result.json",
  JSON.stringify(data, null, 2),
);
const plans = compare(opening, [compare(opening).original.best.ids[0]]);
fs.writeFileSync("evidence/plans.json", JSON.stringify(plans, null, 2));
console.log(result.statement);
