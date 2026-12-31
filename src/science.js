const { check, cmp, planner } = require("./planner");
const initial = () => ({ version: 0, phase: "Draft", ids: [], readings: {} });
function validate(action, p, o) {
  check(
    p && typeof p === "object" && !Array.isArray(p),
    "Payload must be an object",
  );
  const keys = (...fields) =>
    check(
      Object.keys(p).sort().join(",") === fields.sort().join(",") &&
        Object.keys(p).length === fields.length,
      "Unexpected or missing payload field",
    );
  if (action === "SAVE") {
    keys("ids");
    planner(o).score(p.ids);
    return { ids: [...p.ids].sort() };
  }
  if (action === "REPORT") {
    check(
      ["HIT", "MISS", "CLOUD"].includes(p.kind) &&
        o.sites.some((s) => s.id === p.site),
      "Unknown reading or site",
    );
    check(
      Number.isSafeInteger(p.revision) && p.revision >= 1,
      "Revision must be a positive integer",
    );
    if (p.kind === "HIT") {
      keys("site", "revision", "kind", "first", "last");
      check(
        [p.first, p.last].every(
          (t) => Number.isInteger(t) && Math.abs(t) <= 60000,
        ) && p.first < p.last,
        "Enter ordered integer contacts within ±60000 ms",
      );
    } else keys("site", "revision", "kind");
  } else {
    check(["LOCK", "SEAL"].includes(action), "Unknown action");
    keys();
  }
  return p;
}
function apply(o, state, cmd) {
  const { action, payload: p } = cmd;
  check(
    state.version === cmd.version,
    "Version conflict. Refresh the live record.",
  );
  check(state.phase !== "Sealed", "Campaign sealed");
  const next = structuredClone(state);
  next.version++;
  if (action === "SAVE" || action === "LOCK") {
    check(state.phase === "Draft", "Deployment is locked");
    if (action === "SAVE") {
      next.ids = p.ids;
      next.plan = planner(o).score(p.ids);
    } else {
      check(state.ids.length, "Save a deployment first");
      next.phase = "Live";
      next.lockedAt = next.version;
      next.forecasts = o.sites.map(({ id, q, offset }) => ({ id, q, offset }));
    }
  } else {
    check(state.phase === "Live", "Lock a deployment first");
    if (action === "REPORT") {
      check(state.ids.includes(p.site), "Site was not deployed");
      check(
        (state.readings[p.site]?.revision || 0) + 1 === p.revision,
        "Revision conflict",
      );
      const offset = o.sites.find((s) => s.id === p.site).offset;
      next.readings[p.site] = {
        ...p,
        offset,
        actor: cmd.actor,
        key: cmd.key,
        version: next.version,
        ...(p.kind === "HIT"
          ? { network: [p.first - offset, p.last - offset] }
          : {}),
      };
    } else {
      check(
        state.ids.every((id) => state.readings[id]),
        "Pending observations",
      );
      next.phase = "Sealed";
    }
  }
  return next;
}
function factor(obs, p) {
  if (!obs || obs.kind === "CLOUD") return 0;
  if (obs.kind === "MISS" || p.kind === "MISS")
    return Math.log(obs.kind === p.kind ? 0.98 : 0.02);
  return (
    Math.log(0.98) -
    ((obs.network[0] - p.first) ** 2 + (obs.network[1] - p.last) ** 2) / 80000
  );
}
function infer(o, state, omit = "") {
  const sites = o.sites.filter((s) => state.ids.includes(s.id)),
    reading = (s) =>
      omit === "*" || omit === s.id ? null : state.readings[s.id];
  const clear = sites.filter(
    (s) => reading(s) && reading(s).kind !== "CLOUD",
  ).length;
  const rows = o.disks.map((d, i) => {
    const effects = sites.map((s) => ({
      site: s.id,
      prediction: s.pred[i],
      logFactor: factor(reading(s), s.pred[i]),
    }));
    return {
      ...d,
      effects,
      log: effects.reduce((v, e) => v + e.logFactor, Math.log(d.weight)),
    };
  });
  const max = Math.max(...rows.map((d) => d.log)),
    sum = rows.reduce((a, d) => a + Math.exp(d.log - max), 0);
  for (const d of rows) d.probability = Math.exp(d.log - max) / sum;
  rows.sort((a, b) => b.probability - a.probability || cmp(a.id, b.id));
  const top = rows[0],
    supported = top.probability >= 0.8 && clear >= 2;
  const verdict = supported ? "Supported " + top.id : "Inconclusive";
  const statement = supported
    ? "Within the simulated disk family, the observations support " +
      top.id +
      " (radius " +
      top.radius +
      " km). This is a model estimate, not a direct measurement of the asteroid."
    : "No single radius is supported. The rule requires two clear stations and at least 80% probability for one candidate.";
  const equivalent = [];
  rows.forEach((a, i) =>
    rows.slice(i + 1).forEach((b) => {
      if (
        a.effects.every((e, k) =>
          ["kind", "first", "last"].every(
            (f) => e.prediction[f] === b.effects[k].prediction[f],
          ),
        )
      )
        equivalent.push([a.id, b.id]);
    }),
  );
  return {
    rows,
    clear,
    verdict,
    statement,
    equivalent,
    sum: rows.reduce((s, d) => s + d.probability, 0),
  };
}
function publication(o, state) {
  const result = infer(o, state);
  result.influence = state.ids.map((site) => {
    const without = infer(o, state, site);
    const delta =
      result.rows[0].probability -
      without.rows.find((d) => d.id === result.rows[0].id).probability;
    return {
      site,
      delta,
      interpretation:
        Math.abs(delta) < 1e-12
          ? "neutral"
          : delta > 0
            ? "supports leader"
            : "weakens leader",
      without: without.verdict,
    };
  });
  return result;
}
module.exports = { initial, validate, apply, factor, infer, publication };
