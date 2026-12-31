const fs = require("node:fs"),
  crypto = require("node:crypto");
const digest = (obj) =>
  crypto
    .createHash("sha256")
    .update(
      JSON.stringify(obj, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, v[k]]),
            )
          : v,
      ),
    )
    .digest("hex");
const names = ["constant", "logistic", "table"];
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
function features(r) {
  if (
    ![r.cloud, r.humidity, r.wind].every(Number.isFinite) ||
    r.cloud < 0 ||
    r.cloud > 100 ||
    r.humidity < 0 ||
    r.humidity > 100 ||
    r.wind < 0
  )
    throw Error(
      "Invalid or missing cloud, humidity or wind at " + (r.id || r.station),
    );
  return [1, (r.cloud - 50) / 50, (r.humidity - 50) / 50, (r.wind - 8) / 10];
}
const bucket = (r) => Math.min(4, Math.floor(r.cloud / 20));
const sigmoid = (w, x) =>
  1 / (1 + Math.exp(-x.reduce((s, v, j) => s + v * w[j], 0)));
function fit(rows) {
  const rate = mean(rows.map((r) => r.usable)),
    w = [0, 0, 0, 0],
    X = rows.map(features);
  for (let k = 0; k < 800; k++) {
    let g = [0, 0, 0, 0];
    X.forEach((x, i) => {
      let e = sigmoid(w, x) - rows[i].usable;
      for (let j = 0; j < 4; j++) g[j] += e * x[j];
    });
    for (let j = 0; j < 4; j++)
      w[j] -= 0.4 * (g[j] / rows.length + (j ? 0.001 * w[j] : 0));
  }
  const table = Array.from({ length: 5 }, (_, i) => {
    const b = rows.filter((r) => bucket(r) === i);
    return (b.reduce((a, r) => a + r.usable, 0) + 4 * rate) / (b.length + 4);
  });
  return { constant: rate, logistic: w, table };
}
function forecast(m, r, name = m.selected) {
  let x = features(r);
  if (name === "constant") return m.constant;
  if (name === "table") return m.table[bucket(r)];
  if (name !== "logistic") throw Error("Unknown weather model");
  return sigmoid(m.logistic, x);
}
function metrics(rows, m) {
  return Object.fromEntries(
    names.map((name) => {
      let a = rows.map((r) => ({ q: forecast(m, r, name), y: r.usable }));
      const summary = (b) => ({
        n: b.length,
        mean: b.length ? mean(b.map((v) => v.q)) : null,
        observed: b.length ? mean(b.map((v) => v.y)) : null,
      });
      return [
        name,
        {
          ...summary(a),
          brier: a.length ? mean(a.map((v) => (v.q - v.y) ** 2)) : null,
          bands: Array.from({ length: 5 }, (_, i) =>
            summary(a.filter((v) => Math.min(4, Math.floor(v.q * 5)) === i)),
          ),
        },
      ];
    }),
  );
}
function train(rows, sky) {
  const archive = digest(rows);
  rows = rows.map((r) => ({ ...r, station: r.id ?? r.station }));
  let seen = new Set();
  for (let r of rows) {
    features(r);
    let k = r.night + ":" + r.station;
    if (
      !Number.isInteger(r.night) ||
      r.night < 1 ||
      r.night > 120 ||
      ![0, 1].includes(r.usable) ||
      !r.station ||
      seen.has(k)
    )
      throw Error("Invalid archive record " + k);
    seen.add(k);
  }
  const until = (n) => rows.filter((r) => r.night <= n),
    dev = rows.filter((r) => r.night > 75 && r.night <= 90),
    hold = rows.filter((r) => r.night > 90);
  if (!until(75).length || !dev.length || !hold.length)
    throw Error("Incomplete time split");
  const development = metrics(dev, fit(until(75)));
  const selected = names
    .slice()
    .sort((a, b) => development[a].brier - development[b].brier)[0];
  const model = {
    ...fit(until(90)),
    selected,
    archive,
    features: ["intercept", "(cloud-50)/50", "(humidity-50)/50", "(wind-8)/10"],
    tableRule: "20% cloud bands, 4 pseudo-observations at training mean",
    split: "1-75 fit, 76-90 select, 1-90 refit, 91-120 evaluate",
    seed: null,
    command: "npm run train",
    tolerance: 1e-9,
  };
  model.id = "weather-v1-" + digest(model).slice(0, 14);
  const groups = { all: metrics(hold, model) };
  for (const id of new Set(hold.map((r) => r.station)))
    groups["site:" + id] = metrics(
      hold.filter((r) => r.station === id),
      model,
    );
  for (const z of new Set(sky.stations.map((s) => s.zone))) {
    let ids = sky.stations.filter((s) => s.zone === z).map((s) => s.id);
    groups["zone:" + z] = metrics(
      hold.filter((r) => ids.includes(r.station)),
      model,
    );
  }
  return { model, development, groups };
}
if (require.main === module) {
  const out = train(
    require("../data/nights.json"),
    require("../data/sky.json"),
  );
  fs.writeFileSync("data/model.json", JSON.stringify(out, null, 2) + "\n");
  console.log(out.model.id, out.model.selected);
}
module.exports = { features, forecast, train, metrics, digest };
