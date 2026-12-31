import { Chip } from "./Track";
import React, { useState, useEffect } from "react";
const f = (n) => (n == null ? "—" : Number(n).toFixed(5)),
  pct = (n) => (n == null ? "—" : (100 * n).toFixed(2) + "%");
const pred = (p) =>
  p.kind === "MISS"
    ? "MISS"
    : p.first +
      " to " +
      p.last +
      " ms (" +
      Number(p.duration.toPrecision(6)) +
      " ms)";
function observed(r) {
  return !r
    ? "Pending"
    : r.kind +
        " r" +
        r.revision +
        (r.network
          ? " · local " +
            r.first +
            ", " +
            r.last +
            " → network " +
            r.network.join(", ") +
            " ms"
          : "");
}
function Table({ head, rows }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Plan({ p, title, refPlan }) {
  if (!p)
    return (
      <article data-label={title}>
        <h3>{title}</h3>No deployment
      </article>
    );
  const changes = p.pairs
    .map((a, i) => [
      a.pair,
      a.sites.join(", ") || "—",
      Object.entries(a.zones)
        .map(([k, v]) => k + " " + pct(v))
        .join(" · "),
      pct(a.probability),
      f(a.contribution),
      a.contribution - (refPlan?.pairs[i].contribution ?? 0),
    ])
    .sort((a, b) => Math.abs(b[5]) - Math.abs(a[5]));
  return (
    <article data-label={title}>
      <small>
        {title} · {p.model}
      </small>
      <h3>{p.ids.join(" · ")}</h3>
      {p.cost} credits · {p.unused} left · {p.score.toFixed(9)}
      {refPlan && (
        <p>
          Δ score {(p.score - refPlan.score).toFixed(9)} · Δ cost{" "}
          {p.cost - refPlan.cost}
          <br />
          Added{" "}
          {p.ids.filter((i) => !refPlan.ids.includes(i)).join(", ") || "none"} /
          removed{" "}
          {refPlan.ids.filter((i) => !p.ids.includes(i)).join(", ") || "none"}
          <br />
          Largest pair change {changes[0][0]} ({f(changes[0][5])})
        </p>
      )}
      <details>
        <summary>Pair contributions</summary>
        <Table
          head={["Pair", "Sites", "Zones", "Chance", "Value", "Δ"]}
          rows={changes.map((a) => [...a.slice(0, 5), refPlan ? f(a[5]) : "—"])}
        />
      </details>
    </article>
  );
}
export function Planning({
  opening: o,
  state,
  request,
  base,
  actor,
  disabled,
  send,
  say,
  disk,
  pick,
  manual,
  select,
  exclude,
  remove,
}) {
  const [score, setScore] = useState(null),
    [plans, show] = useState(null),
    [group, filter] = useState("all"),
    [reason, explain] = useState("");
  const ids = manual ?? state.ids,
    weather = o.weather,
    original = plans?.original.best;
  useEffect(() => {
    let live = true;
    request(base + "/search", { exclude: exclude ? [exclude] : [] })
      .then((p) => {
        if (live) show(p);
      })
      .catch((e) => say(e.message));
    return () => {
      live = false;
    };
  }, [exclude]);
  useEffect(() => {
    let live = true;
    setScore(null);
    explain("");
    if (ids.length)
      request(base + "/score", { ids })
        .then((s) => {
          if (live) setScore(s);
        })
        .catch((e) => {
          if (live) explain(e.message);
        });
    return () => {
      live = false;
    };
  }, [ids.join("|")]);
  return (
    <>
      <section>
        <small>
          {weather.model.id} / {weather.model.selected}
        </small>
        <h2>
          {ids.length} / {o.sky.limit} stations ·{" "}
          {o.sites
            .filter((s) => ids.includes(s.id))
            .reduce((a, s) => a + s.cost, 0)}{" "}
          / {o.sky.budget} credits
        </h2>
        <progress
          aria-label="Credits used"
          value={o.sites
            .filter((s) => ids.includes(s.id))
            .reduce((a, s) => a + s.cost, 0)}
          max={o.sky.budget}
        />
        <div className="tools">
          <button
            className="primary"
            disabled={!original}
            onClick={() => select(original.ids)}
          >
            Preview optimum
          </button>
          <span>
            {original
              ? "Best score " + original.score.toFixed(9)
              : "Optimising…"}
          </span>
        </div>
        <Table
          head={[
            "Use",
            "Station",
            "Zone",
            "x, y km",
            "Cost",
            "Usable",
            "Network contacts",
            "Evidence",
          ]}
          rows={o.sites.map((s) => [
            <input
              type="checkbox"
              aria-label={"Select " + s.id}
              checked={ids.includes(s.id)}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...ids, s.id]
                    : ids.filter((i) => i !== s.id),
                )
              }
            />,
            <button onClick={() => pick(s.id)}>{s.id}</button>,
            s.zone,
            s.x + ", " + s.y,
            s.cost,
            pct(s.q),
            pred(s.pred[disk]),
            state.ids.includes(s.id) ? observed(state.readings[s.id]) : "—",
          ])}
        />
        <div className="cards">
          <Plan title="Last saved plan" p={state.plan} />
          <Plan
            title={manual ? "Unsaved selection" : "Selection preview"}
            p={score}
            refPlan={state.plan || original}
          />
        </div>
        {state.phase !== "Draft" && (
          <Plan title="Locked network" p={state.plan} />
        )}
        <p>{reason}</p>
        {actor === "director" && state.phase === "Draft" && (
          <>
            <button
              disabled={
                disabled ||
                !score ||
                score.ids.join() !== [...ids].sort().join()
              }
              onClick={async () => {
                if (await send("SAVE", { ids })) select(null);
              }}
            >
              Save plan
            </button>
            <button
              disabled={disabled || !state.ids.length || !!manual}
              onClick={() => send("LOCK")}
            >
              Lock saved plan
            </button>
          </>
        )}
        <button onClick={() => select(null)}>Reset preview</button>
      </section>
      <section>
        <h2>Decision comparison</h2>
        <label>
          Exclude from alternative
          <select value={exclude} onChange={(e) => remove(e.target.value)}>
            <option value="">No exclusion</option>
            {o.sites.map((s) => (
              <option key={s.id}>{s.id}</option>
            ))}
          </select>
        </label>
        {plans ? (
          <>
            <p>
              {plans.original.count} feasible plans · {f(plans.original.ms)} ms
            </p>
            <button disabled={!original} onClick={() => select(original.ids)}>
              Preview recommendation
            </button>
            <div className="cards">
              <Plan title="Optimal" p={original} />
              {plans.alternate && (
                <Plan
                  title="Exclusion"
                  p={plans.alternate.best}
                  refPlan={original}
                />
              )}
              {[
                ["Extra credit", plans.extra.best],
                ["Greedy", plans.greedy],
                ["Above 70%", plans.threshold],
                ["Constant model", plans.constant.best],
              ].map(([title, p]) => (
                <Plan key={title} title={title} p={p} refPlan={original} />
              ))}
            </div>
          </>
        ) : (
          "Searching…"
        )}
      </section>
      <section>
        <h2>Forecast calibration</h2>
        <select
          aria-label="Archive group"
          value={group}
          onChange={(e) => filter(e.target.value)}
        >
          {Object.keys(weather.groups).map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        {Object.entries(weather.groups[group]).map(([k, m]) => (
          <details key={k}>
            <summary>
              {k} · n={m.n} · Brier {f(m.brier)} · observed {pct(m.observed)}
            </summary>
            <Table
              head={["Band", "Count", "Mean forecast", "Observed"]}
              rows={m.bands.map((b, i) => [
                i * 20 + "–" + (i + 1) * 20 + "%",
                b.n,
                pct(b.mean),
                pct(b.observed),
              ])}
            />
          </details>
        ))}
      </section>
    </>
  );
}
export function Observation({
  state,
  actor,
  send,
  disabled,
  draft,
  change,
  opening: o,
  disk,
  historic,
}) {
  const site = draft.site || state.ids[0],
    kind = draft.kind || "MISS",
    revision = (state.readings[site]?.revision || 0) + 1;
  const report = (k) =>
    send("REPORT", {
      site,
      revision,
      kind: k,
      ...(k === "HIT" ? { first: +draft.first, last: +draft.last } : {}),
    });
  return (
    <section className="observation">
      <div className="row g-3">
        {state.phase === "Live" && actor === "observer" && !historic && (
          <form
            className="col-lg-5"
            onSubmit={(e) => {
              e.preventDefault();
              report(kind);
            }}
          >
            <small>LOCAL INSTRUMENT TIME</small>
            <label>
              Deployed station
              <select
                value={site}
                onChange={(e) => change({ site: e.target.value })}
              >
                {state.ids.map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
            <div className="modes">
              {["HIT", "MISS", "CLOUD"].map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => change({ kind: k })}
                >
                  {k}
                </button>
              ))}
            </div>
            {kind === "HIT" && (
              <p id="contact-help">
                Enter local times in whole milliseconds. Negative values are
                allowed. The end must be later than the start.
              </p>
            )}
            {kind === "HIT" && (
              <div className="row g-2">
                {["first", "last"].map((k) => (
                  <label className="col-6" key={k}>
                    {k === "first" ? "Start" : "End"} (ms)
                    <input
                      required
                      type="number"
                      aria-describedby="contact-help"
                      min="-60000"
                      max="60000"
                      step="1"
                      value={draft[k] ?? ""}
                      onChange={(e) => change({ [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
            )}
            {Object.keys(draft).length > 0 && (
              <p aria-live="polite">
                Draft saved on this device. Check {site} and submit to send the
                report.
              </p>
            )}
            <button
              className="primary w-100"
              disabled={
                disabled ||
                (kind === "HIT" &&
                  draft.first !== "" &&
                  draft.last !== "" &&
                  Number(draft.last) <= Number(draft.first))
              }
            >
              Submit {kind} · revision {revision}
            </button>
            {kind === "HIT" &&
              draft.first &&
              draft.last &&
              Number(draft.last) <= Number(draft.first) && (
                <p role="alert">End time must be later than start time.</p>
              )}
          </form>
        )}
        <div className="col">
          <h2>Field log</h2>
          {!state.ids.length && <p>No deployment saved.</p>}
          {state.ids.map((i) => {
            const r = state.readings[i];
            return (
              <div className="logrow" key={i}>
                <b>{i}</b>
                <Chip kind={r?.kind || "Pending"} revision={r?.revision} />
                <span>{r ? observed(r) : "Awaiting report"}</span>
              </div>
            );
          })}
          {state.phase === "Draft" && <p>Waiting for network lock.</p>}
          {state.phase === "Live" && actor === "director" && (
            <button
              className="primary"
              disabled={disabled || state.ids.some((i) => !state.readings[i])}
              onClick={() => send("SEAL")}
            >
              Seal campaign
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
export function Review({
  state,
  result,
  opening: o,
  base,
  request,
  actor,
  say,
  omit,
  setOmit: set,
}) {
  const [alt, show] = useState(null);
  useEffect(() => {
    let active = true;
    show(null);
    if (omit)
      request(
        base +
          "/preview?version=" +
          state.version +
          "&omit=" +
          encodeURIComponent(omit),
      )
        .then((r) => {
          if (active) show(r);
        })
        .catch((e) => say(e.message));
    return () => {
      active = false;
    };
  }, [omit, state.version]);
  async function save() {
    try {
      const data = await request(base + "/export?version=" + state.version),
        a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      a.download = data.campaign + "-v" + state.version + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      say(e.message);
    }
  }
  return (
    <section>
      <small>
        {o.release} · {o.weather.model.id} ·{" "}
        {state.phase === "Sealed" ? "Publication" : "Provisional"}
      </small>
      <h2>{result.verdict}</h2>
      <p>{result.statement} Support requires ≥80% and two clear readings.</p>
      <p>
        {result.clear} clear readings · Total probability {result.sum}
      </p>
      <Table
        head={[
          "Disk",
          "Centre km",
          "Radius km",
          "Prior",
          "Posterior",
          "Preview",
        ]}
        rows={result.rows.map((r) => [
          r.id,
          r.center,
          r.radius,
          pct(r.prior),
          <>
            <span className="prob">
              <span style={{ width: pct(r.probability) }} />
            </span>{" "}
            {r.probability.toPrecision(7)}
          </>,
          alt ? pct(alt.rows.find((x) => x.id === r.id).probability) : "—",
        ])}
      />
      {result.equivalent.map((a) => (
        <p key={a.join()}>
          {a.join(" and ")} have identical predictions here. Their odds stay at
          the prior ratio.
        </p>
      ))}
      {omit === "*" && (
        <p>
          Clouds preserve prior odds. Seek a clear reading where the leading
          candidates predict different outcomes or contact times.
        </p>
      )}
      <h3>Evidence for {result.rows[0].id}</h3>
      <Table
        head={[
          "Site",
          "Effective evidence",
          "Prediction",
          "Log factor",
          "Effect on leader",
          "Without",
        ]}
        rows={result.rows[0].effects.map((e, i) => {
          let a = result.influence[i];
          return [
            e.site,
            observed(state.readings[e.site]),
            pred(e.prediction),
            f(e.logFactor),
            a.interpretation + " " + f(a.delta),
            a.without,
          ];
        })}
      />
      <div className="tools">
        <label>
          Temporary comparison
          <select value={omit} onChange={(e) => set(e.target.value)}>
            <option value="">Recorded evidence</option>
            <option value="*">All cloud</option>
            {state.ids.map((i) => (
              <option key={i} value={i}>
                Remove {i}
              </option>
            ))}
          </select>
        </label>
        {alt && <strong>Preview · {alt.verdict}</strong>}
        {actor === "analyst" && <button onClick={save}>Export evidence</button>}
        <button onClick={() => window.print()}>
          Print / Export Publication
        </button>
      </div>
      {result.rows.map((r) => (
        <details key={r.id}>
          <summary>Disk {r.id} likelihoods</summary>
          {r.effects.map((e) => (
            <p key={e.site}>
              {e.site} · {pred(e.prediction)} · log factor {f(e.logFactor)}
            </p>
          ))}
        </details>
      ))}
    </section>
  );
}
