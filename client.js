// Built from client-source.jsx; native DSH client module.
window.__ModuleLoader__.load({id:'dsh-editline',factory:(require)=>{var module={exports:{}};var exports=module.exports;
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// client-source.jsx
var client_source_exports = {};
__export(client_source_exports, {
  CSS: () => CSS,
  MessageRow: () => MessageRow,
  apply: () => apply,
  createStore: () => createStore,
  inject: () => inject
});
module.exports = __toCommonJS(client_source_exports);
var import_react = __toESM(require("react"), 1);

// contract.js
var PACKAGE = "dsh-editline";
var NAMESPACE = "editline";
var SOURCE = `plugin:${PACKAGE}`;
var MAX_TEXT = 2e5;
var REQUEST_ID = /^[\w-]{12,100}$/;
var isText = (value, max) => typeof value === "string" && value.length <= max;
var CHECKS = {
  requestId: (v) => REQUEST_ID.test(typeof v === "string" ? v : "") || "\u8BF7\u6C42\u6807\u8BC6\u4E0D\u5408\u6CD5\uFF0C\u9700\u8981 12 \u5230 100 \u4F4D\u5B57\u6BCD\u3001\u6570\u5B57\u3001\u4E0B\u5212\u7EBF\u6216\u8FDE\u5B57\u7B26\u3002",
  seq: (v) => Number.isSafeInteger(v) && v >= 0 || "\u6D88\u606F\u5E8F\u53F7\u4E0D\u5408\u6CD5\u3002",
  messageId: (v) => isText(v, 200) && v !== "" || "\u65E0\u6CD5\u5B9A\u4F4D\u539F\u6D88\u606F\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5\u3002",
  originalText: (v) => isText(v, MAX_TEXT) || "\u7F3A\u5C11\u539F\u6D88\u606F\u6587\u672C\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5\u3002",
  text: (v) => isText(v, MAX_TEXT) && v.trim() !== "" || `\u65B0\u6D88\u606F\u4E0D\u80FD\u4E3A\u7A7A\uFF0C\u4E14\u4E0D\u8D85\u8FC7 ${MAX_TEXT} \u4E2A\u5B57\u7B26\u3002`
};
function requestOf(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("\u7F16\u8F91\u8BF7\u6C42\u7684\u683C\u5F0F\u4E0D\u6B63\u786E\u3002");
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(CHECKS, key)) throw new Error(`\u8BF7\u6C42\u5E26\u6709\u4E0D\u652F\u6301\u7684\u5B57\u6BB5\uFF1A${key}`);
  }
  const request = {};
  for (const [key, check] of Object.entries(CHECKS)) {
    const verdict = check(value[key]);
    if (verdict !== true) throw new Error(verdict);
    request[key] = value[key];
  }
  return request;
}
var strict = (name, parse = (value) => value) => ({
  mode: "strict",
  typeSymbol: `${PACKAGE}#${name}`,
  create: () => ({ parse })
});
var sessionCodec = {
  ...strict("SessionId", (id) => {
    if (typeof id !== "string" || id === "" || id.length > 200) throw new Error("\u4F1A\u8BDD\u6807\u8BC6\u4E0D\u5408\u6CD5\u3002");
    return id;
  }),
  typeSymbol: "@deepseek-ai/dsh-session/types#SessionId"
};
var EXTRA_PARAMETERS = {
  state: [],
  mutate: [{ name: "request", wire: "request", source: "json", codec: strict("EditRequest", requestOf) }]
};
var REMOTE = {
  package: PACKAGE,
  face: "host",
  schemas: [],
  model: { services: [], events: [], objects: [] },
  invocations: Object.entries(EXTRA_PARAMETERS).map(([method, extra]) => ({
    id: `${NAMESPACE}/${method}`,
    service: NAMESPACE,
    namespace: NAMESPACE,
    method,
    invocation: { kind: "direct" },
    parameters: [{ name: "agent", wire: "agentId", source: "lookup", lookup: "agent", codec: sessionCodec }, ...extra],
    cancellation: { parameter: "signal" },
    result: strict("ActionResult")
  }))
};

// visibility.js
var seqHidden = (seq, state) => state.cuts?.some((cut) => seq >= cut.fromSeq && seq < cut.untilSeq) ?? false;
var turnHidden = (turn, state) => Number.isFinite(turn) && (state.cuts || []).some((cut) => turn >= cut.fromTurn && turn <= cut.toTurn);
function hideNode({ key, turn }, state) {
  if (!key && !Number.isFinite(turn)) return false;
  if (key && [...state.hiddenIds || [], ...state.hiddenCommandIds || []].some((id) => key.endsWith(id))) return true;
  return turnHidden(turn, state);
}

// rail.js
var hasCuts = (state) => Array.isArray(state?.cuts) && state.cuts.length > 0;
var signature = (state) => JSON.stringify(state?.cuts ?? []);
function remember(compute) {
  let seen, cuts, result;
  return (value, state) => {
    if (value !== seen || state.cuts !== cuts) {
      result = compute(value, state);
      seen = value;
      cuts = state.cuts;
    }
    return result;
  };
}
function without(list, state) {
  const kept = list.filter((entry) => !turnHidden(entry?.turn, state));
  return kept.length === list.length ? list : kept;
}
function outlineView() {
  const filter = remember(without);
  return (outline, state) => Array.isArray(outline) && hasCuts(state) ? filter(outline, state) : outline;
}
function snapshotView() {
  const filter = remember(without);
  const view = remember((snapshot, state) => ({ ...snapshot, navigation: { items: () => {
    const items = snapshot.navigation.items();
    return Array.isArray(items) ? filter(items, state) : items;
  } } }));
  return (snapshot, state) => typeof snapshot?.navigation?.items === "function" && hasCuts(state) ? view(snapshot, state) : snapshot;
}
function wrap(source, store, view) {
  const { getSnapshot, subscribe } = source;
  if (typeof getSnapshot !== "function" || typeof subscribe !== "function") return () => {
  };
  const read = () => view(getSnapshot.call(source), store.getSnapshot());
  const listen = (listener) => {
    const stops = [subscribe.call(source, listener), store.observe(() => listener())];
    return () => {
      for (const stop of stops) if (typeof stop === "function") stop();
    };
  };
  source.getSnapshot = read;
  source.subscribe = listen;
  return () => {
    if (source.getSnapshot === read) source.getSnapshot = getSnapshot;
    if (source.subscribe === listen) source.subscribe = subscribe;
  };
}
function installRail(ctx, sessionId, store) {
  const stops = [];
  const stop = () => {
    while (stops.length) stops.pop()();
  };
  try {
    const binding = ctx.sessions.binding(sessionId);
    const outline = binding?.session?.projections?.faceOf?.("turnOutline");
    const conversation = binding && ctx.uiConversation?.binding?.(sessionId);
    const chat = conversation?.target?.("chat");
    if (outline) stops.push(wrap(outline, store, outlineView()));
    if (chat) stops.push(wrap(chat, store, snapshotView()));
    if ((outline || chat) && typeof conversation?.rebuild === "function") {
      let seen = "[]", live = true;
      const check = () => {
        const next = signature(store.getSnapshot());
        if (next === seen) return;
        seen = next;
        queueMicrotask(() => {
          if (!live) return;
          try {
            conversation.rebuild();
          } catch (error) {
            console.warn("dsh-editline: the turn rail could not refresh.", error);
          }
        });
      };
      const watch = store.observe(check);
      stops.push(() => {
        live = false;
        watch();
      });
      check();
    }
  } catch (error) {
    stop();
    console.warn("dsh-editline: the turn rail will keep listing edited turns.", error);
  }
  return stop;
}

// client-source.jsx
var h = import_react.default.createElement;
var EMPTY = Object.freeze({ status: "loading", editable: [], cuts: [], hiddenIds: [], hiddenCommandIds: [] });
function textOf(content) {
  return (content || []).filter((part) => part.type === "text").map((part) => part.text).join("\n");
}
function contentOf(content) {
  const attachments = [], extraBlocks = [];
  for (const part of content || []) {
    if (part.type === "text") continue;
    if ((part.type === "image" || part.type === "file") && part.attachment) attachments.push({ type: part.type, attachment: part.attachment });
    else extraBlocks.push(part);
  }
  return { text: textOf(content), attachments, extraBlocks };
}
var labels = { edit: "\u7F16\u8F91", copy: "\u590D\u5236" };
function Icon({ name }) {
  const paths = { edit: "m11.5 2.5 2 2-8 8-3 1 1-3 8-8ZM10 4l2 2", copy: "M5 5h8v9H5zM3 11H2V2h8v1" };
  return h("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, h("path", { d: paths[name] }));
}
function requestIdOf() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID().replaceAll("-", "");
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function copyText(text) {
  const legacy = () => {
    const previous = document.activeElement, area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
    document.body.append(area);
    area.select();
    try {
      document.execCommand("copy");
    } catch {
    }
    area.remove();
    previous?.focus?.();
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(legacy);
  else legacy();
}
function fit(field) {
  if (!field) return;
  field.style.height = "auto";
  if (field.scrollHeight > 0) field.style.height = `${field.scrollHeight}px`;
}
function MessageRow({ node, renderFactorySlot, loadImage, sessionId, store }) {
  const data = node.data, snapshot = (0, import_react.useSyncExternalStore)(store.subscribe, store.getSnapshot);
  const original = textOf(data.content), content = (0, import_react.useMemo)(() => contentOf(data.content), [data.content]);
  const [editing, setEditing] = (0, import_react.useState)(false), [draft, setDraft] = (0, import_react.useState)(original), [busy, setBusy] = (0, import_react.useState)(false), [error, setError] = (0, import_react.useState)(""), [requestId, setRequestId] = (0, import_react.useState)(null), [heldTarget, setHeldTarget] = (0, import_react.useState)(null), [recovering, setRecovering] = (0, import_react.useState)(false);
  const field = (0, import_react.useRef)(null), row = (0, import_react.useRef)(null), lastRequest = (0, import_react.useRef)(null);
  const editable = snapshot.editable?.find((item) => item.seq === data.seq);
  const hidden = seqHidden(data.seq, snapshot);
  (0, import_react.useLayoutEffect)(() => {
    if (editing) {
      field.current?.focus();
      field.current?.setSelectionRange(draft.length, draft.length);
    }
  }, [editing]);
  (0, import_react.useLayoutEffect)(() => {
    if (editing) fit(field.current);
  }, [editing, draft]);
  (0, import_react.useLayoutEffect)(() => {
    if (!editing) return;
    const refit = () => fit(field.current);
    window.addEventListener("resize", refit);
    return () => window.removeEventListener("resize", refit);
  }, [editing]);
  function open() {
    setDraft(original);
    setError("");
    setHeldTarget(editable);
    setRecovering(false);
    setRequestId(requestIdOf());
    setEditing(true);
  }
  function cancel() {
    if (busy) return;
    setEditing(false);
    setError("");
    setRequestId(null);
    setHeldTarget(null);
  }
  async function submit() {
    if (busy || !(heldTarget || editable)) return;
    setBusy(true);
    setError("");
    const request = recovering ? lastRequest.current : { requestId, seq: data.seq, messageId: (heldTarget || editable).id, originalText: original, text: draft };
    lastRequest.current = request;
    try {
      const result = await store.mutate(request);
      if (!result.ok) {
        setRecovering(result.historyChanged === true);
        setError(result.error || "\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u7F16\u8F91\u6587\u5B57\u5DF2\u4FDD\u7559\u3002");
        return;
      }
      setEditing(false);
      setRequestId(null);
    } catch (failure) {
      setError(failure.message || "\u8FDE\u63A5\u5931\u8D25\uFF0C\u7F16\u8F91\u6587\u5B57\u5DF2\u4FDD\u7559\uFF0C\u8BF7\u91CD\u8BD5\u3002");
    } finally {
      setBusy(false);
    }
  }
  if (hidden && !editing) return h("span", { "data-editline-empty": true, "data-editline-session": sessionId, ref: row });
  const facts = { ...data.referenceLabels ? { sessionLabels: data.referenceLabels } : {}, ...data.skillNames ? { skillNames: data.skillNames } : {} };
  const renderContent = (prepared) => renderFactorySlot("conversation.chat.user.content", { content: prepared, loadImage, facts, interactive: true });
  const button = (name, onClick, disabled = false) => h("button", { type: "button", className: "editline-icon", title: labels[name], "aria-label": labels[name], disabled, onClick: (event) => {
    event.stopPropagation();
    onClick();
  } }, h(Icon, { name }));
  return h(
    "div",
    { className: "editline-row", ref: row, "data-editline-row": true, "data-editline-session": sessionId, "data-editline-editing": editing || void 0 },
    editing ? h(
      "div",
      { className: "editline-edit" },
      content.attachments.length > 0 || content.extraBlocks.length > 0 ? renderContent({ ...content, text: "" }) : null,
      h(
        "div",
        { className: "editline-box" },
        h("textarea", { ref: field, value: draft, rows: 1, "aria-label": "\u7F16\u8F91\u6D88\u606F", disabled: busy || recovering, onChange: (event) => {
          setDraft(event.target.value);
          setRequestId(requestIdOf());
        }, onKeyDown: (event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            event.stopPropagation();
            cancel();
          }
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            void submit();
          }
        } }),
        h(
          "div",
          { className: "editline-bar" },
          h("button", { type: "button", className: "editline-btn", disabled: busy, onClick: cancel }, recovering ? "\u5173\u95ED" : "\u53D6\u6D88"),
          h("button", { type: "button", className: "editline-btn editline-primary", title: "\u53D1\u9001\uFF08Ctrl+Enter\uFF09", disabled: busy || !draft.trim(), onClick: () => void submit() }, busy ? "\u6B63\u5728\u53D1\u9001\u2026" : recovering ? "\u91CD\u8BD5" : "\u53D1\u9001")
        )
      )
    ) : renderContent(content),
    error ? h("div", { className: "editline-error", role: "alert" }, error) : null,
    snapshot.status === "error" ? h("div", { className: "editline-error", role: "alert" }, `\u6D88\u606F\u7F16\u8F91\u6682\u4E0D\u53EF\u7528\uFF1A${snapshot.error}`) : null,
    !editing ? h(
      "div",
      { className: "editline-actions" },
      typeof data.time === "number" ? h("time", {}, new Date(data.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })) : null,
      button("copy", () => copyText(original)),
      data.source?.kind === "user" ? h("span", { key: "edit", title: !editable ? "\u8FD9\u6761\u6D88\u606F\u5DF2\u4E0D\u5728\u6709\u6548\u4E0A\u4E0B\u6587\u4E2D" : void 0 }, button("edit", open, !editable)) : null
    ) : null
  );
}
function createStore(ctx, sessionId, scan) {
  let snapshot = EMPTY, bindingStop, timer, inflight, dirty = false, stopped = false;
  const listeners = /* @__PURE__ */ new Set(), observers = /* @__PURE__ */ new Set();
  const remote = () => ctx.get("remote.editline");
  const notify = () => {
    for (const listener of [...listeners, ...observers]) listener();
    scan(sessionId, snapshot);
  };
  const accept = (value) => {
    snapshot = { ...value, cuts: JSON.stringify(value.cuts) === JSON.stringify(snapshot.cuts) ? snapshot.cuts : value.cuts, status: "ready" };
    notify();
  };
  async function refresh() {
    if (stopped) return;
    if (inflight) {
      dirty = true;
      return inflight;
    }
    inflight = (async () => {
      try {
        const reply = await remote().state(sessionId);
        if (reply.ok && reply.value.ok) accept(reply.value);
        else {
          snapshot = { ...snapshot, status: "error", error: reply.value?.error || reply.error?.message || "\u8BFB\u53D6\u6D88\u606F\u72B6\u6001\u5931\u8D25" };
          notify();
        }
      } catch (error) {
        snapshot = { ...snapshot, status: "error", error: error.message };
        notify();
      }
    })();
    try {
      await inflight;
    } finally {
      inflight = void 0;
      if (dirty) {
        dirty = false;
        void refresh();
      }
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      void refresh();
    }, 120);
  }
  const api = {
    subscribe(listener) {
      listeners.add(listener);
      if (!bindingStop) {
        bindingStop = ctx.sessions.binding(sessionId)?.eventSource.subscribe(schedule) || (() => {
        });
        void refresh();
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          bindingStop?.();
          bindingStop = void 0;
          clearTimeout(timer);
        }
      };
    },
    getSnapshot: () => snapshot,
    // Hears every change without starting the refreshes that a subscription starts; the turn rail uses it.
    observe(listener) {
      observers.add(listener);
      return () => observers.delete(listener);
    },
    async mutate(request) {
      const response = await remote().mutate(sessionId, request);
      if (!response.ok) throw new Error(response.error?.message || "\u8FDE\u63A5\u5931\u8D25\uFF0C\u7F16\u8F91\u6587\u5B57\u5DF2\u4FDD\u7559\u3002");
      const value = response.value;
      if (value.sessionId) accept(value);
      return value;
    },
    refresh,
    close() {
      stopped = true;
      bindingStop?.();
      clearTimeout(timer);
      listeners.clear();
      observers.clear();
    }
  };
  return api;
}
var CSS = `
[data-editline-hidden]{display:none!important}
.editline-row{display:flex;flex-direction:column;align-items:flex-end;gap:8px;min-width:0;width:100%;font:inherit}
.editline-actions{display:flex;align-items:center;gap:5px;color:var(--dsw-alias-label-tertiary,#999);font-size:12px;padding:0 7px}
.editline-icon{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;background:transparent;color:inherit;border-radius:7px;cursor:pointer}
.editline-icon:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff14);color:var(--dsw-alias-label-primary,#eee)}
.editline-icon:disabled{opacity:.35;cursor:default}
.editline-edit{display:flex;flex-direction:column;align-items:flex-end;gap:8px;width:100%}
.editline-box{box-sizing:border-box;width:100%;padding:12px 16px 10px;border-radius:var(--dsw-radius-xl,20px);background:var(--dsw-specific-bubble,#2c2c2e);color:var(--dsw-alias-label-primary,#f9fafb)}
.editline-box textarea{display:block;box-sizing:border-box;width:100%;max-height:50vh;margin:0;padding:0;border:0;outline:none;resize:none;overflow-y:auto;background:transparent;color:inherit;font:inherit;font-size:var(--dsh-content-font-size,14px);line-height:calc(22px + var(--dsh-content-font-delta,0px))}
.editline-box textarea:disabled{opacity:.7}
.editline-bar{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
.editline-btn{height:32px;padding:0 16px;border:0;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,#ffffff14);color:inherit;cursor:pointer;font:inherit;font-size:13px;font-weight:500}
.editline-btn:hover{filter:brightness(1.15)}
.editline-primary{background:var(--dsw-alias-label-primary,#f9fafb);color:var(--dsw-alias-bg-base,#0f0f0f)}
.editline-primary:hover{filter:brightness(.92)}
.editline-btn:disabled{opacity:.4;cursor:default;filter:none}
.editline-error{color:var(--dsw-alias-state-error-primary,#f87171);font-size:12px;max-width:760px}
`;
var inject = ["remote", "sessions", "uiConversation", "slots"];
async function apply(ctx) {
  const unmount = await ctx.remote.$mount({ package: PACKAGE, descriptors: REMOTE.invocations });
  ctx.effect(() => unmount, "editline: remote");
  const style = document.createElement("style");
  style.setAttribute("data-editline", "");
  style.textContent = CSS;
  document.head.append(style);
  ctx.effect(() => () => style.remove(), "editline: styles");
  const stores = /* @__PURE__ */ new Map(), activeStates = /* @__PURE__ */ new Map();
  function scan(sessionId, state) {
    activeStates.set(sessionId, state);
    const flows = /* @__PURE__ */ new Set();
    for (const row of document.querySelectorAll("[data-editline-session]")) {
      if (row.getAttribute("data-editline-session") !== sessionId) continue;
      const flow = row.closest('[data-slot="conversation.chat.flow"]');
      if (flow) flows.add(flow);
    }
    for (const flow of flows) {
      for (const node of flow.querySelectorAll("[data-chat-turn],[data-chat-node-key]")) {
        const turn = node.hasAttribute("data-chat-turn") ? Number(node.getAttribute("data-chat-turn")) : NaN;
        if (!node.querySelector("[data-editline-editing]") && hideNode({ key: node.getAttribute("data-chat-node-key") || "", turn }, state)) node.setAttribute("data-editline-hidden", "");
        else node.removeAttribute("data-editline-hidden");
      }
    }
  }
  const observer = new MutationObserver(() => {
    for (const [id, state] of activeStates) scan(id, state);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  ctx.effect(() => () => {
    observer.disconnect();
    for (const store of stores.values()) store.close();
    for (const node of document.querySelectorAll("[data-editline-hidden]")) node.removeAttribute("data-editline-hidden");
  }, "editline: session state");
  const rails = /* @__PURE__ */ new Map();
  let closed = false;
  ctx.effect(() => () => {
    closed = true;
    for (const rail of rails.values()) rail.stop();
    rails.clear();
  }, "editline: turn rail");
  function attach(id, store) {
    const binding = ctx.sessions.binding(id);
    if (closed || !binding || rails.get(id)?.binding === binding) return;
    rails.get(id)?.stop();
    rails.set(id, { binding, stop: installRail(ctx, id, store) });
  }
  const getStore = (id) => {
    if (!stores.has(id)) stores.set(id, createStore(ctx, id, scan));
    const store = stores.get(id);
    if (rails.get(id)?.binding !== ctx.sessions.binding(id)) queueMicrotask(() => attach(id, store));
    return store;
  };
  ctx.slots.inject("conversation.chat.node", () => ctx.slots.register({
    name: "conversation.chat.node",
    key: "user",
    priority: -1e3,
    inject: (sessionId) => ({ sessionId, store: getStore(sessionId) })
  }, MessageRow));
}

return module.exports;}});
