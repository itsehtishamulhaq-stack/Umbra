const test = require("node:test"),
  a = require("node:assert/strict");
const { contact, planner, open } = require("../src/planner"),
  { forecast } = require("../src/weather"),
  { initial, apply, validate, infer, factor } = require("../src/science");
const sky = require("../data/sky.json"),
  weather = require("../data/model.json"),
  o = open(sky, weather),
  p = planner(o);
const disk = { center: 0, radius: 4 },
  chord = (x, y) => contact({ x, y }, disk, 8);
const close = (x, y) => a.ok(Math.abs(x - y) < 1e-9);
test("central crossing", () =>
  a.deepEqual(chord(0, 0), {
    kind: "HIT",
    first: -500,
    last: 500,
    duration: 1000,
  }));
test("tangent", () => a.equal(chord(0, 4).kind, "MISS"));
test("outside", () => a.equal(chord(0, -5).kind, "MISS"));
test("negative half rounds upward", () => a.equal(chord(0.004, 0).first, -499));
test("sub-millisecond hit", () => a.equal(chord(0, 3.99999999).kind, "HIT"));
for (const [label, modify] of Object.entries({
  duplicate: (s) => (s.stations[1].id = s.stations[0].id),
  wind: (s) => (s.stations[0].wind = -1),
  humidity: (s) => delete s.stations[0].humidity,
  cloud: (s) => (s.stations[0].cloud = 101),
  speed: (s) => (s.speed = 0),
  weight: (s) => (s.hypotheses[0].weight = 0),
  radius: (s) => (s.hypotheses[0].radius = -1),
  limit: (s) => (s.limit = 7),
  offset: (s) => (s.stations[0].clock = Infinity),
  cost: (s) => (s.stations[0].cost = 0),
}))
  test("reject " + label, () => {
    let s = structuredClone(sky);
    modify(s);
    a.throws(() => open(s, weather));
  });
test("unfamiliar site", () => {
  const s = sky.stations[0];
  close(
    forecast(weather.model, s),
    forecast(weather.model, { ...s, id: "new" }),
  );
});
for (const ids of [
  [],
  ["Gul", "Gul"],
  ["unknown"],
  ["Haro", "Eagle", "Indus", "Gul"],
])
  test("reject invalid plan " + ids.join(), () => a.throws(() => p.score(ids)));
test("exclusion with no sites", () =>
  a.equal(
    planner(o, { exclude: o.sites.map((s) => s.id) }).search().best,
    null,
  ));
for (const [name, obs, kind, q] of [
  ["absent", undefined, "HIT", 1],
  ["cloud", { kind: "CLOUD" }, "MISS", 1],
  ["miss", { kind: "MISS" }, "MISS", 0.98],
  ["miss against hit", { kind: "MISS" }, "HIT", 0.02],
  ["hit against miss", { kind: "HIT" }, "MISS", 0.02],
  [
    "200ms error",
    { kind: "HIT", network: [200, 0] },
    "HIT",
    0.98 * Math.exp(-0.5),
  ],
])
  test(name, () =>
    close(Math.exp(factor(obs, { kind, first: 0, last: 0 })), q),
  );
test("MISS forbids contacts", () =>
  a.throws(() =>
    validate("REPORT", { site: "Gul", kind: "MISS", revision: 1, first: 0 }, o),
  ));
test("strict time order", () =>
  a.throws(() =>
    validate(
      "REPORT",
      { site: "Gul", kind: "HIT", first: 10, last: 10, revision: 1 },
      o,
    ),
  ));
test("lock needs selection", () =>
  a.throws(() => apply(o, initial(), { version: 0, action: "LOCK" })));
const saved = apply(o, initial(), {
    action: "SAVE",
    version: 0,
    payload: { ids: ["Gul"] },
  }),
  live = apply(o, saved, { version: 1, action: "LOCK" });
test("cannot seal pending", () =>
  a.throws(() => apply(o, live, { action: "SEAL", version: 2 })));
test("skip revision", () =>
  a.throws(() =>
    apply(o, live, {
      action: "REPORT",
      version: 2,
      payload: { site: "Gul", revision: 2, kind: "MISS" },
    }),
  ));
test("subtract signed calibration", () =>
  a.deepEqual(
    apply(o, live, {
      action: "REPORT",
      version: 2,
      payload: {
        site: "Gul",
        kind: "HIT",
        first: -1325,
        last: 1175,
        revision: 1,
      },
    }).readings.Gul.network,
    [-1375, 1125],
  ));
test("extreme residuals", () => {
  const model = structuredClone(o);
  for (const s of model.sites) s.pred.fill({ kind: "HIT", first: 0, last: 1 });
  const r = infer(model, {
    ids: ["Gul"],
    readings: { Gul: { kind: "HIT", network: [-60000, 60000] } },
  });
  close(r.sum, 1);
  a.equal(r.verdict, "Inconclusive");
});
test("two clear sites and 80 percent", () => {
  const world = structuredClone(o);
  world.disks = world.disks.slice(0, 3);
  world.disks.forEach((d, i) => (d.weight = i ? 1 : 8));
  world.sites.forEach((s) => s.pred.fill({ kind: "MISS" }));
  const state = {
    ids: ["Bannu", "Dadu"],
    readings: { Bannu: { kind: "MISS" } },
  };
  a.equal(infer(world, state).verdict, "Inconclusive");
  state.readings.Dadu = { kind: "MISS" };
  a.match(infer(world, state).verdict, /Supported/);
  world.disks[0].weight = 7.9;
  a.equal(infer(world, state).verdict, "Inconclusive");
});
// Independent bit masks, direct interval tests and explicit zone reduction.
test("seed 241833 independent exhaustive optimum", () => {
  let seed = 241833;
  for (let n = 0; n < 5; n++) {
    const s = structuredClone(sky);
    s.stations = s.stations.slice(0, 6);
    s.limit = 3;
    s.stations.forEach(
      (x) => (x.y = ((seed = (seed * 16807) % 2147483647) % 31) - 15),
    );
    const world = open(s, weather),
      all = [];
    for (let mask = 1; mask < 64; mask++) {
      const pick = world.sites.filter((x, j) => mask & (1 << j)),
        cost = pick.reduce((n, x) => n + x.cost, 0);
      if (cost > s.budget || pick.length > s.limit) continue;
      let score = 0;
      for (const u of s.hypotheses)
        for (const v of s.hypotheses)
          if (u.id < v.id) {
            const hit = (x, h) =>
              x.y > h.centre - h.radius && x.y < h.centre + h.radius;
            let miss = 1;
            for (const z of new Set(pick.map((x) => x.zone)))
              miss *=
                1 -
                Math.max(
                  0,
                  ...pick
                    .filter((x) => x.zone === z && hit(x, u) !== hit(x, v))
                    .map((x) => x.q),
                );
            score += ((1 - miss) * u.weight * v.weight) / 10000;
          }
      all.push({ ids: pick.map((x) => x.id), cost, score });
    }
    const max = Math.max(...all.map((x) => x.score)),
      winner = all
        .filter((x) => max - x.score <= 1e-9)
        .sort(
          (a, b) =>
            a.cost - b.cost ||
            a.ids.length - b.ids.length ||
            (a.ids.join() < b.ids.join() ? -1 : 1),
        )[0];
    const got = planner(world).search();
    a.equal(got.count, all.length);
    a.deepEqual(got.best.ids, winner.ids);
    close(got.best.score, winner.score);
  }
});
