const { features, forecast, digest } = require("./weather");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function check(ok, msg) {
  if (!ok) throw Error(msg);
}
function contact(s, d, v) {
  const dy = Math.abs(s.y - d.center);
  if (dy >= d.radius) return { kind: "MISS" };
  const L = Math.sqrt((d.radius - dy) * (d.radius + dy));
  return {
    kind: "HIT",
    first: Math.round((1000 * (s.x - L)) / v),
    last: Math.round((1000 * (s.x + L)) / v),
    duration: (2000 * L) / v,
  };
}
function open(sky, weather, release = "local") {
  const { speed, budget, limit } = sky;
  const stations = sky.stations?.map((s) => ({
    ...s,
    offset: s.clock ?? s.offset,
  }));
  const candidates = (sky.hypotheses ?? sky.candidates)?.map((d) => ({
    ...d,
    center: d.centre ?? d.center,
  }));
  check(Number.isFinite(speed) && speed > 0, "Speed must be positive");
  check(Number.isFinite(budget) && budget > 0, "Invalid budget");
  check(
    Number.isInteger(limit) && limit >= 1 && limit <= 6,
    "Limit must be 1 to 6",
  );
  check(
    Array.isArray(stations) && stations.length >= 6 && stations.length <= 18,
    "Expected 6 to 18 stations",
  );
  check(
    Array.isArray(candidates) &&
      candidates.length >= 3 &&
      candidates.length <= 10,
    "Expected 3 to 10 disks",
  );
  for (const group of [stations, candidates]) {
    let ids = new Set();
    for (const r of group) {
      check(
        typeof r.id === "string" &&
          /^[A-Za-z0-9_-]+$/.test(r.id) &&
          !ids.has(r.id) &&
          !["__proto__", "constructor", "prototype"].includes(r.id),
        "Invalid or duplicate ID " + r.id,
      );
      ids.add(r.id);
    }
  }
  for (const s of stations) {
    check(
      [s.x, s.y, s.cost].every(Number.isFinite) &&
        s.cost > 0 &&
        Number.isSafeInteger(s.offset) &&
        typeof s.zone === "string" &&
        s.zone.trim(),
      "Invalid coordinates, cost, zone or offset at " + s.id,
    );
    features(s);
  }
  check(
    stations.some((s) => s.cost <= budget),
    "No affordable instrument",
  );
  for (const d of candidates)
    check(
      [d.center, d.radius, d.weight].every(Number.isFinite) &&
        d.radius > 0 &&
        d.weight > 0,
      "Invalid disk " + d.id,
    );
  const total = candidates.reduce((a, d) => a + d.weight, 0);
  check(Number.isFinite(total), "Prior weight overflow");
  const disks = candidates.map((d) => ({ ...d, prior: d.weight / total }));
  const sites = stations
    .map((s) => ({
      ...s,
      q: forecast(weather.model, s),
      pred: disks.map((d) => contact(s, d, speed)),
    }))
    .sort((a, b) => cmp(a.id, b.id));
  for (const s of sites)
    for (const p of s.pred)
      if (p.kind === "HIT")
        check(
          Number.isSafeInteger(p.first) &&
            Number.isSafeInteger(p.last) &&
            Number.isFinite(p.duration),
          "Unrepresentable interval at " + s.id,
        );
  return { sky, weather, release, catalogue: digest(sky), sites, disks };
}
function planner(
  o,
  { exclude = [], extra = 0, model = o.weather.model.selected } = {},
) {
  const { disks, sky } = o,
    budget = sky.budget + extra;
  check(
    [0, 1].includes(extra) &&
      Array.isArray(exclude) &&
      exclude.every((id) => o.sites.some((s) => s.id === id)),
    "Bad preview constraint",
  );
  const sites = o.sites
    .filter((s) => !exclude.includes(s.id))
    .map((s) => ({ ...s, q: forecast(o.weather.model, s, model) }));
  const zones = [...new Set(sites.map((s) => s.zone))];
  const pairs = [];
  disks.forEach((a, i) =>
    disks.slice(i + 1).forEach((b, k) => {
      let j = i + 1 + k;
      pairs.push({
        pair: a.id + " / " + b.id,
        weight: a.prior * b.prior,
        distinct: new Set(
          sites.filter((s) => s.pred[i].kind !== s.pred[j].kind),
        ),
      });
    }),
  );
  const cost = (list) => list.reduce((v, s) => v + s.cost, 0);
  function value(list, detail) {
    let score = 0;
    for (const p of pairs) {
      const maxima = new Map();
      for (const s of list)
        if (p.distinct.has(s))
          maxima.set(s.zone, Math.max(maxima.get(s.zone) || 0, s.q));
      let miss = 1;
      for (const q of maxima.values()) miss *= 1 - q;
      let contribution = p.weight * (1 - miss);
      score += contribution;
      if (detail)
        detail.push({
          pair: p.pair,
          sites: list.filter((s) => p.distinct.has(s)).map((s) => s.id),
          zones: Object.fromEntries(zones.map((z) => [z, maxima.get(z) || 0])),
          probability: 1 - miss,
          contribution,
        });
    }
    return score;
  }
  function score(ids) {
    check(
      Array.isArray(ids) && ids.length > 0 && ids.length <= sky.limit,
      "Choose 1 to " + sky.limit + " sites",
    );
    const list = sites.filter((s) => ids.includes(s.id));
    check(list.length === ids.length, "Unknown, duplicate or excluded site");
    const spent = cost(list);
    check(spent <= budget, "Budget exceeded");
    const pairs = [];
    return {
      ids: list.map((s) => s.id),
      model,
      cost: spent,
      unused: budget - spent,
      score: value(list, pairs),
      pairs,
    };
  }
  function search(all = false) {
    const t = performance.now(),
      plans = [];
    let max = -Infinity;
    function visit(start, list, spent) {
      for (let i = start; i < sites.length; i++) {
        const s = sites[i],
          c = spent + s.cost;
        if (c > budget) continue;
        const group = [...list, s],
          v = value(group);
        max = Math.max(max, v);
        plans.push({ ids: group.map((s) => s.id), cost: c, score: v });
        if (group.length < sky.limit) visit(i + 1, group, c);
      }
    }
    visit(0, [], 0);
    const best = plans
      .filter((p) => max - p.score <= 1e-9)
      .sort(
        (a, b) =>
          a.cost - b.cost ||
          a.ids.length - b.ids.length ||
          cmp(a.ids.join("\0"), b.ids.join("\0")),
      )[0];
    return {
      best: best ? score(best.ids) : null,
      count: plans.length,
      ms: performance.now() - t,
      ...(all ? { plans } : {}),
    };
  }
  function greedy(threshold = -1) {
    let ids = [],
      remaining = budget;
    for (const s of [...sites].sort((a, b) => b.q - a.q || cmp(a.id, b.id)))
      if (s.q > threshold && s.cost <= remaining && ids.length < sky.limit) {
        ids.push(s.id);
        remaining -= s.cost;
      }
    return ids.length ? score(ids) : null;
  }
  return { score, search, greedy };
}
function compare(o, exclude = []) {
  const p = planner(o);
  return {
    original: p.search(),
    alternate: exclude.length ? planner(o, { exclude }).search() : null,
    extra: planner(o, { extra: 1 }).search(),
    constant: planner(o, { model: "constant" }).search(),
    greedy: p.greedy(),
    threshold: p.greedy(0.7),
  };
}
module.exports = { contact, open, planner, compare, cmp, check };
