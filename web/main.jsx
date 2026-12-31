import React, { useContext, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
  useNavigate,
} from "react-router-dom";
import { Provider } from "react-redux";
import "bootstrap/dist/css/bootstrap.min.css";
import "./style.css";
import { Planning, Observation, Review } from "./views";
import Track from "./Track";
import {
  Session,
  store,
  actions,
  json,
  useRemoteLifecycle,
} from "./useRemoteLifecycle";
const pages = {
  planning: "Planning",
  observe: "Observation",
  reconstruct: "Reconstruction",
};
function Mark() {
  return (
    <span className="word">
      <i className="eclipse" />
      UMBRA
    </span>
  );
}
function App() {
  const [user, set] = useState(JSON.parse(sessionStorage.session || "null")),
    [name, role] = useState("director"),
    [pass, pw] = useState(""),
    [msg, say] = useState(""),
    [contrast, theme] = useState(localStorage.contrast === "true");
  const loc = useLocation(),
    nav = useNavigate();
  useEffect(() => {
    document.documentElement.classList.toggle("contrast", contrast);
    localStorage.contrast = String(contrast);
  }, [contrast]);
  function out(expired = false) {
    if (!expired)
      for (const k of Object.keys(localStorage))
        if (k.startsWith("umbra:" + user.role + ":"))
          localStorage.removeItem(k);
    sessionStorage.removeItem("session");
    set(null);
    store.dispatch(actions.reset());
    say(
      expired
        ? "Session expired. Sign in to recover pending work."
        : "Signed out.",
    );
  }
  async function request(url, b) {
    try {
      return await json(url, b, user.token);
    } catch (e) {
      if (e.status === 401) out(true);
      throw e;
    }
  }
  const home =
    "/campaigns/meridian/" +
    ({ director: "planning", observer: "observe", analyst: "reconstruct" }[
      user?.role
    ] || "planning");
  if (!user && loc.pathname !== "/login")
    return (
      <Navigate
        to="/login"
        replace
        state={{ next: loc.pathname + loc.search }}
      />
    );
  if (!user)
    return (
      <main className="login">
        <div className="splash">
          <Mark />
          <div className="planet" />
          <div className="kicker">OCCULTATION OBSERVATORY</div>
          <h1>
            The night a star
            <br />
            disappeared.
          </h1>
          <p>Plan the network. Record the shadow. Reconstruct its path.</p>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              say("Signing in…");
              const u = await json("/login", { name, password: pass });
              sessionStorage.session = JSON.stringify(u);
              set(u);
              pw("");
              say("");
            } catch (e) {
              say(e.message);
            }
          }}
        >
          <small>SECURE CONSOLE</small>
          <h2>Station sign-in</h2>
          <label>
            Console role
            <select value={name} onChange={(e) => role(e.target.value)}>
              {["director", "observer", "analyst"].map((a) => (
                <option key={a} value={a}>
                  {a[0].toUpperCase() + a.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Password
            <input
              required
              autoComplete="current-password"
              type="password"
              value={pass}
              onChange={(e) => pw(e.target.value)}
            />
          </label>
          <button className="primary w-100">Sign in</button>
          <p role="status">{msg}</p>
        </form>
      </main>
    );
  return (
    <Session.Provider
      value={{ actor: user.role, out, request, say, msg, contrast, theme }}
    >
      <Routes>
        <Route path="/campaigns/:campaignName/:page" element={<Shell />} />
        <Route
          path="*"
          element={
            <Navigate
              to={
                loc.state?.next && loc.state.next.startsWith("/campaigns/")
                  ? loc.state.next
                  : home
              }
              replace
            />
          }
        />
      </Routes>
    </Session.Provider>
  );
}
function Shell() {
  const { page, campaignName: name } = useParams(),
    [q] = useSearchParams(),
    v = q.get("version") ?? q.get("at");
  if (!Object.hasOwn(pages, page)) return <Navigate to="/" />;
  return <Console key={name + ":" + v} {...{ page, name, v }} />;
}
function Console({ name, page, v }) {
  const ctx = useContext(Session),
    { actor, out, say, msg, contrast, theme } = ctx,
    nav = useNavigate(),
    life = useRemoteLifecycle(name, v);
  const { data, historic, busy, error, pending, send, reload, manual } = life;
  const [site, pick] = useState(""),
    [disk, choose] = useState(null),
    [target, setTarget] = useState(name),
    [omit, setOmit] = useState(""),
    [exclude, remove] = useState(""),
    [switching, toggle] = useState(false);
  const state = data?.state,
    o = data?.opening,
    path = "/campaigns/" + encodeURIComponent(name) + "/",
    suffix = historic ? "?version=" + v : "";
  const preview =
    (page === "planning" && (manual || exclude)) ||
    (page === "reconstruct" && omit) ||
    disk !== null;
  const props = {
    ...ctx,
    ...life,
    ...data,
    pick,
    site,
    disk:
      disk ??
      Math.max(
        0,
        o?.disks.findIndex((d) => d.id === data.result.rows[0].id) ?? 0,
      ),
    choose,
    omit,
    setOmit,
    exclude,
    remove,
  };
  useEffect(() => {
    say("");
  }, [name, v]);
  return (
    <>
      <header>
        <div className="bar wrap">
          <Mark />
          <button
            className="campaign"
            onClick={() => toggle(!switching)}
            aria-label="Switch campaign"
          >
            {name} ▾
          </button>
          <span className="version">v{state?.version ?? v ?? "…"}</span>
          <span className={"chip " + state?.phase}>
            {state?.phase || "Loading"}
          </span>
          <span className="model">{o?.weather.model.id}</span>
          <div className="right">
            <span className="role">{actor}</span>
            <button
              title="High contrast and reduced motion"
              aria-label="High contrast"
              aria-pressed={contrast}
              onClick={() => theme(!contrast)}
            >
              ◐
            </button>
            <button onClick={() => out()}>Sign out</button>
          </div>
        </div>
        {switching && (
          <form
            className="tools wrap"
            onSubmit={(e) => {
              e.preventDefault();
              toggle(false);
              nav("/campaigns/" + target + "/" + page);
            }}
          >
            <input
              aria-label="Campaign"
              required
              maxLength={40}
              pattern="[a-z0-9\\-]{1,40}"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
            <button>Open</button>
          </form>
        )}
        {(historic || preview) && (
          <aside>
            {historic
              ? "Historical version " + v + " · Read only"
              : "Preview · Saved evidence unchanged"}{" "}
            <button
              onClick={() => {
                life.select(null);
                remove("");
                setOmit("");
                choose(null);
                if (historic) nav(path + page);
              }}
            >
              {historic ? "Return to live" : "Exit preview"}
            </button>
          </aside>
        )}
      </header>
      <main className="wrap">
        <nav>
          {Object.entries(pages).map(([a, title], i) => (
            <NavLink key={a} to={path + a + suffix}>
              <span>0{i + 1}</span> {title}
            </NavLink>
          ))}
          <span className="sync">
            {error ? "Disconnected" : historic ? "Snapshot" : "●  Live sync"}
          </span>
        </nav>
        <div role="status" className={error || msg ? "notice" : ""}>
          {error || msg || (!data ? "Loading campaign…" : "")}
          {error && <button onClick={reload}>Reconnect</button>}
        </div>
        {!historic && pending && (
          <aside>
            Pending {pending.action} · {pending.key}{" "}
            <button disabled={busy} onClick={() => send(null, null, true)}>
              Retry Safely
            </button>
          </aside>
        )}
        {data && (
          <>
            <div className="heading">
              <h1>
                {page === "planning"
                  ? "Network planning"
                  : page === "observe"
                    ? "Field observations"
                    : "Shadow reconstruction"}
              </h1>
              <span>
                {state.ids.length} / {o.sky.limit} assigned · {o.sites.length}{" "}
                stations · {o.disks.length} candidates
              </span>
            </div>
            {page === "observe" && <Observation {...props} />}
            <Track {...props} />
            {page === "planning" ? (
              <Planning {...props} />
            ) : (
              page === "reconstruct" && <Review {...props} />
            )}
            <section className="journal">
              <h2>Decision journal</h2>
              <NavLink to={path + page + "?version=0"}>
                v0 · Opening catalogue
              </NavLink>
              {!data.events.length && <p>Empty · No accepted decisions yet.</p>}
              {data.events
                .slice()
                .reverse()
                .map((e) => (
                  <div key={e.version}>
                    <NavLink to={path + page + "?version=" + e.version}>
                      v{e.version}
                    </NavLink>{" "}
                    · {e.command.actor} · {e.command.action}{" "}
                    {JSON.stringify(e.command.payload)}{" "}
                    <small>
                      {e.at} {e.request}
                    </small>
                  </div>
                ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </Provider>,
);
