const test = require("node:test"),
  a = require("node:assert/strict"),
  { login } = require("../scripts/rehearsal.cjs");
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
async function request(name, token, body) {
  const r = await fetch(base + "/api/night/" + name, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json() };
}
test("two writers, immutable retry, role, historical cache separation", async () => {
  const name = "race-" + Date.now(),
    d = await login("director"),
    a1 = await login("analyst"),
    o = await login("observer");
  const plan = { action: "plan", key: "a", version: 0, sites: ["Dadu", "Gul"] };
  a.equal((await request(name, "")).status, 401);
  a.equal((await request(name, a1, plan)).status, 403);
  a.equal((await request(name, d, { ...plan, bad: 1 })).status, 400);
  const r = await Promise.all(
    ["a", "b"].map((key) => request(name, d, { ...plan, key })),
  );
  a.deepEqual(r.map((x) => x.status).sort(), [201, 409]);
  const first = r.find((x) => x.status === 201);
  const key = first.data.key;
  a.equal(
    (await request(name, d, { version: 1, key: "lock", action: "lock" }))
      .status,
    201,
  );
  a.deepEqual(
    await request(name, d, { ...plan, key, sites: ["Gul", "Dadu"] }),
    first,
  );
  a.equal(
    (await request(name, d, { ...plan, key, sites: ["Gul"] })).status,
    409,
  );
  a.equal(
    (
      await request(name, o, {
        action: "report",
        key: "x",
        station: "Gul",
        version: 2,
        revision: 1,
        kind: "MISS",
        start: 0,
      })
    ).status,
    400,
  );
  for (const v of [1, 2, 0, 2, 1])
    a.equal((await request(name + "?at=" + v, d)).data.version, v);
  a.equal((await request(name + "?at=3", d)).status, 400);
  a.equal((await request(name + "/events", d)).data.length, 2);
});
