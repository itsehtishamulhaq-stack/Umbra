import React, { useState, useEffect, useRef } from "react";
const pct = (q) => (100 * q).toFixed(1) + "%";
const status = (state, id) =>
  state.readings[id]?.kind ||
  (state.ids.includes(id) ? "Pending" : "Available");
export function Chip({ kind, revision }) {
  return (
    <span className={"chip " + kind}>
      {{ HIT: "◆", MISS: "○", CLOUD: "☁", Pending: "◷", Available: "·" }[kind]}{" "}
      {kind}
      {revision ? " · rev " + revision : ""}
    </span>
  );
}
export default function Track({ opening: o, state, disk, choose, site, pick }) {
  const [t, time] = useState(0),
    [play, run] = useState(false),
    [speed, rate] = useState(0.5),
    [table, show] = useState(false);
  const d = o.disks[disk],
    s =
      o.sites.find((v) => v.id === site) ||
      o.sites.find(
        (v) =>
          v.pred[disk].kind === "HIT" &&
          Math.abs(v.y - d.center) < d.radius / 2,
      ) ||
      o.sites[0];
  const v = o.sky.speed,
    bound = Math.max(
      1,
      ...o.sites.map((r) => Math.abs(r.y)),
      ...o.disks.map((r) => Math.abs(r.center) + r.radius),
      ...o.sites.map((r) => Math.abs(r.x) * 0.68),
    );
  const k = 184 / bound,
    X = (x) => 390 + x * k,
    Y = (y) => 226 - y * k,
    limit = Math.ceil(360000 / k / v);
  const p = s.pred[disk],
    obs = state.readings[s.id],
    h = p.kind === "HIT",
    len = h ? (p.duration * v) / 1000 : 0;
  useEffect(() => {
    if (!play) return;
    let id,
      last = performance.now();
    function tick(now) {
      const delta = (now - last) * speed;
      last = now;
      time((a) => (a + delta > limit ? -limit : a + delta));
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [play, speed, limit]);
  const zones = [...new Set(o.sites.map((a) => a.zone))],
    colors = ["#49e4f3", "#f5b566", "#b8a0ff", "#69e7ab"];
  const scale = 5 * 10 ** Math.floor(Math.log10(bound / 2));
  return (
    <div className="row g-3 hero">
      <div className="col-lg-8">
        <section className="h-100 chart">
          <div className="sub">
            <h2>Shadow trajectory</h2>
            <button onClick={() => show(!table)}>
              {table ? "Show map" : "Table view"}
            </button>
          </div>
          <div className={table ? "printmap" : "map"}>
            <svg
              viewBox="0 0 780 452"
              role="group"
              aria-label="Equal scale, x and y in kilometres"
            >
              <defs>
                <pattern
                  id="grid"
                  width="39"
                  height="39"
                  patternUnits="userSpaceOnUse"
                  x="0"
                  y="31"
                >
                  <path
                    d="M39 0H0V39"
                    fill="none"
                    stroke="#203649"
                    strokeWidth="1"
                  />
                </pattern>
                <radialGradient id="disk">
                  <stop stopColor="#10b6d6" stopOpacity=".04" />
                  <stop offset="85%" stopColor="#0ac0df" stopOpacity=".13" />
                  <stop offset="100%" stopColor="#43e5ff" stopOpacity=".35" />
                </radialGradient>
              </defs>
              <rect width="780" height="452" fill="url(#grid)" />
              {Array.from({ length: 88 }, (_, i) => (
                <circle
                  key={i}
                  cx={(i * 107) % 775}
                  cy={(i * i * 91 + 7) % 447}
                  r={i % 4 === 0 ? 1 : 0.6}
                  fill="#7194aa"
                />
              ))}
              <path d="M26 226H754M390 15V439" stroke="#486079" />
              <text x="708" y="215">
                x (km)
              </text>
              <text x="400" y="20">
                y (km)
              </text>
              <path
                d={"M30 " + Y(d.center) + " H752"}
                stroke="#60dcea"
                strokeDasharray="6 7"
              />
              <text x="730" y={Y(d.center) + 5}>
                ➜
              </text>
              <circle
                cx={X((v * t) / 1000)}
                cy={Y(d.center)}
                r={d.radius * k}
                fill="url(#disk)"
                stroke="#5ee7fa"
                strokeWidth="1.7"
              />
              <path
                transform={
                  "translate(" + X((v * t) / 1000) + " " + Y(d.center) + ")"
                }
                d="M-8 0H8 M0 -8V8"
                stroke="cyan"
              />
              <text x="18" y="27">
                {d.id} / {v} km/s
              </text>
              <path
                d={"M20 421v6h" + scale * k + "v-6"}
                stroke="#99b3ce"
                fill="none"
              />
              <text x="20" y="416">
                {scale} km
              </text>
              {o.sites.map((a) => {
                const r = a.pred[disk],
                  hit = r.kind === "HIT",
                  l = hit ? (r.duration * v) / 2000 : 0,
                  inside = hit && Math.abs((t * v) / 1000 - a.x) < l,
                  c = colors[zones.indexOf(a.zone) % 4],
                  kind = status(state, a.id),
                  left = a.x < 0;
                return (
                  <g
                    key={a.id}
                    transform={"translate(" + X(a.x) + " " + Y(a.y) + ")"}
                    role="button"
                    tabIndex={0}
                    aria-label={"Inspect " + a.id + " " + kind}
                    onClick={() => pick(a.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        pick(a.id);
                      }
                    }}
                  >
                    {hit && (inside || a === s) && (
                      <path
                        d={"M" + -l * k + " 0 H" + l * k}
                        className={inside ? "glow" : ""}
                        stroke={inside ? "#ffc66c" : "#80d2f6"}
                        strokeWidth={inside ? 3 : 1}
                      />
                    )}
                    <circle
                      r="13"
                      fill="transparent"
                      stroke={a === s ? "white" : "transparent"}
                    />
                    <circle
                      className={"pulse " + kind}
                      r="8"
                      stroke={c}
                      fill="none"
                    />
                    <circle r="5" fill={c} stroke="#07101f" strokeWidth="2" />
                    <text
                      x={left ? -16 : 16}
                      y="5"
                      textAnchor={left ? "end" : "start"}
                      className="maplabel"
                    >
                      {a.id}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className="legend">
              {zones.map((z, i) => (
                <span key={z} style={{ color: colors[i % 4] }}>
                  ● Zone {z}
                </span>
              ))}
            </div>
          </div>
          {table && (
            <div className="scroll twin">
              <table aria-label="Station telemetry">
                <thead>
                  <tr>
                    {[
                      "Site",
                      "Zone",
                      "x, y km",
                      "Credits",
                      "Usable",
                      "Network ms",
                      "Evidence",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {o.sites.map((a) => {
                    let p = a.pred[disk];
                    return (
                      <tr key={a.id}>
                        <td>
                          <button onClick={() => pick(a.id)}>{a.id}</button>
                        </td>
                        <td>{a.zone}</td>
                        <td>
                          {a.x}, {a.y}
                        </td>
                        <td>{a.cost}</td>
                        <td>{pct(a.q)}</td>
                        <td>
                          {p.kind === "MISS"
                            ? "MISS"
                            : p.first + " → " + p.last}
                        </td>
                        <td>{status(state, a.id)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="playback">
            <button
              aria-label={play ? "Pause" : "Play"}
              onClick={() => run(!play)}
            >
              {play ? "Ⅱ" : "▶"}
            </button>
            <output>{Math.round(t)} ms</output>
            <input
              aria-label="Time cursor in milliseconds"
              type="range"
              min={-limit}
              max={limit}
              value={Math.round(t)}
              onChange={(e) => time(+e.target.value)}
            />
            <select
              aria-label="Playback speed"
              value={speed}
              onChange={(e) => rate(+e.target.value)}
            >
              {[0.25, 0.5, 1, 2].map((a) => (
                <option value={a} key={a}>
                  {a}×
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                run(false);
                time(0);
              }}
            >
              ↺
            </button>
          </div>
        </section>
      </div>
      <div className="col-lg-4">
        <section className="h-100 inspector">
          <div className="sub">
            <small>STATION INSPECTOR</small>
            <Chip kind={status(state, s.id)} revision={obs?.revision} />
          </div>
          <select
            aria-label="Inspect station"
            value={s.id}
            onChange={(e) => pick(e.target.value)}
          >
            {o.sites.map((a) => (
              <option key={a.id}>{a.id}</option>
            ))}
          </select>
          <p>
            Zone {s.zone} · ({s.x}, {s.y}) km · clock {s.offset} ms
          </p>
          <div className="stats">
            <div>
              Usable sky<b>{pct(s.q)}</b>
            </div>
            <div>
              Deployment<b>{s.cost} credits</b>
            </div>
          </div>
          <p>
            Cloud {s.cloud}% · RH {s.humidity}% · Wind {s.wind} m/s
          </p>
          <label>
            Candidate disk
            <select
              aria-label="Candidate disk"
              value={disk}
              onChange={(e) => choose(+e.target.value)}
            >
              {o.disks.map((a, i) => (
                <option key={i} value={i}>
                  {a.id} · R {a.radius} km · y {a.center} km
                </option>
              ))}
            </select>
          </label>
          <div className="interval">
            <small>NETWORK CONTACTS</small>
            <h3>{h ? p.first + " → " + p.last + " ms" : "MISS"}</h3>
            {h ? (
              <details>
                <summary>Chord {+len.toFixed(5)} km</summary>
                {len} km · {p.duration} ms
              </details>
            ) : (
              "Outside or tangent to the disk"
            )}
          </div>
          <p>
            Latest ·{" "}
            {obs
              ? obs.kind +
                " rev " +
                obs.revision +
                (obs.network ? " · " + obs.network.join(" → ") + " ms" : "")
              : state.ids.includes(s.id)
                ? "Pending"
                : "No reading"}
          </p>
          <div className="printonly">
            {d.id} · R {d.radius} km · centre {d.center} km · t {Math.round(t)}{" "}
            ms
          </div>
        </section>
      </div>
    </div>
  );
}
