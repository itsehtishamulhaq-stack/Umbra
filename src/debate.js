const { open, planner } = require("./planner");
const fs = require("node:fs");
const weather = {
  model: { id: "debate-fixed", selected: "constant", constant: 0.8 },
};
const sky = {
  id: "debate",
  speed: 8,
  budget: 2,
  limit: 2,
  hypotheses: [
    { id: "A", centre: 0, radius: 4, weight: 3 },
    { id: "B", centre: 5, radius: 2, weight: 2 },
    { id: "C", centre: 10, radius: 1, weight: 1 },
  ],
  stations: [0, 3, 5, 10, 15, 18].map((y, i) => ({
    id: "S" + (i + 1),
    x: i,
    y,
    zone: i < 2 ? "east" : "west",
    clock: 0,
    cost: 1,
    cloud: 10,
    wind: 2,
    humidity: 30,
  })),
};
function run() {
  return {
    sky: structuredClone(sky),
    ...planner(open(sky, weather)).search(true),
  };
}
const shared = run();
sky.stations[1].zone = "ridge";
const separate = run();
const out = { weather, shared, separate };
for (const s of [shared, separate])
  console.table(
    s.plans.map((p) => ({
      ...p,
      ids: p.ids.join(" "),
      chosen: p.ids.join() === s.best.ids.join(),
    })),
  );
fs.mkdirSync("evidence", { recursive: true });
fs.writeFileSync("evidence/debate.json", JSON.stringify(out, null, 2));
