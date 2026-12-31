const fs = require("node:fs");
const load = (i) => JSON.parse(fs.readFileSync(process.argv[i], "utf8"));
const restored = load(2),
  original = load(3);
require("node:assert/strict").deepEqual(restored.state, original.state);
if (restored.campaign !== original.campaign) throw Error("Different campaign");
fs.mkdirSync("exports", { recursive: true });
fs.writeFileSync(
  "exports/restored.json",
  JSON.stringify({ ...restored, result: original.result }),
);
