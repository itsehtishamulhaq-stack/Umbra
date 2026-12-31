import { createContext, useContext, useEffect, useState, useRef } from "react";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
export const Session = createContext(null);
const initialState = { current: null, history: {}, manual: null, scope: "" };
const slice = createSlice({
  name: "campaign",
  initialState,
  reducers: {
    activate(s, { payload }) {
      if (s.scope !== payload) {
        s.scope = payload;
        s.current = null;
        s.manual = null;
      }
    },
    received(s, { payload: { scope, data, historical } }) {
      if (s.scope !== scope) return;
      s.current = data;
      if (historical) s.history[scope] = data;
    },
    select(s, { payload }) {
      s.manual = payload;
    },
    reset: () => initialState,
  },
});
export const actions = slice.actions,
  store = configureStore({ reducer: slice.reducer });
export async function json(url, body, token) {
  const response = await fetch("/service" + url, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(Error(String(data.message || "Service unavailable")), {
      status: response.status,
    });
  return data;
}
export function useRemoteLifecycle(name, v) {
  const { actor, request, say } = useContext(Session);
  const dispatch = useDispatch(),
    scope = name + ":" + v,
    base = "/campaigns/" + encodeURIComponent(name),
    prefix = "umbra:" + actor + ":" + name + ":",
    historic = v !== null;
  const data = useSelector((s) => (s.scope === scope ? s.current : null)),
    manual = useSelector((s) => s.manual);
  const read = (k, f) =>
    JSON.parse(localStorage.getItem(prefix + k) || JSON.stringify(f));
  const [pending, setPending] = useState(() => read("pending", null)),
    [draft, setDraft] = useState(() => read("draft", {})),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    seq = useRef(0);
  const change = (x) => {
    const d = { ...draft, ...x };
    localStorage.setItem(prefix + "draft", JSON.stringify(d));
    setDraft(d);
  };
  function select(ids) {
    dispatch(actions.select(ids));
    if (!historic) {
      if (ids) localStorage.setItem(prefix + "selection", JSON.stringify(ids));
      else localStorage.removeItem(prefix + "selection");
    }
  }
  async function reload() {
    const id = ++seq.current;
    try {
      const next = await request(
        base + (historic ? "?version=" + encodeURIComponent(v) : ""),
      );
      if (seq.current === id) {
        dispatch(actions.received({ scope, data: next, historical: historic }));
        fail("");
      }
    } catch (e) {
      if (seq.current === id) fail(e.message);
    }
  }
  useEffect(() => {
    dispatch(actions.activate(scope));
    dispatch(actions.select(historic ? null : read("selection", null)));
    reload();
    const timer = historic ? null : setInterval(reload, 4000);
    return () => {
      clearInterval(timer);
      seq.current++;
    };
  }, [scope]);
  function remember(b) {
    if (b) localStorage.setItem(prefix + "pending", JSON.stringify(b));
    else localStorage.removeItem(prefix + "pending");
    setPending(b);
  }
  async function send(action, p = {}, retry = false) {
    if (historic || busy || (!retry && pending) || !data) return;
    const b = retry
      ? pending
      : {
          key: crypto.randomUUID(),
          version: data.state.version,
          action: action === "SAVE" ? "plan" : action.toLowerCase(),
          ...(p.ids
            ? { sites: p.ids }
            : p.site
              ? {
                  station: p.site,
                  revision: p.revision,
                  kind: p.kind,
                  ...(p.kind === "HIT" ? { start: p.first, end: p.last } : {}),
                }
              : {}),
        };
    remember(b);
    setBusy(true);
    say("Pending · Sending " + b.action);
    try {
      const ack = await request("/api/night/" + name, b);
      remember(null);
      say("Accepted v" + ack.version + " · Request " + ack.request);
      if (b.action === "report") {
        localStorage.removeItem(prefix + "draft");
        setDraft({});
      }
      if (b.action === "plan") select(null);
      await reload();
      return true;
    } catch (e) {
      if ([400, 403, 409].includes(e.status)) {
        remember(null);
        say("Rejected · " + e.message);
        reload();
      } else say("Acknowledgement unknown. The original command is stored.");
    } finally {
      setBusy(false);
    }
  }
  return {
    data,
    manual,
    select,
    pending,
    draft,
    change,
    busy,
    error,
    reload,
    send,
    base,
    historic,
    disabled: historic || busy || !!pending || !!error,
  };
}
