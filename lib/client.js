window.__ModuleLoader__.load({ id: "dsh-workspace-groups", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.jsx
var index_exports = {};
__export(index_exports, {
  GroupsBoundary: () => GroupsBoundary,
  WorkspaceGroups: () => WorkspaceGroups,
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_jsx_runtime = require("react/jsx-runtime");
var name = "workspace-groups";
var inject = ["slots", "workspaces", "sessions", "uiWorkspace"];
var API = "/api/workspace-groups";
var UNGROUPED = "§ungrouped";
var ARCHIVE_FILTER_KEY = "dsh.workspaceGroups.archivedFilter";
var ARCHIVE_FILTERS = [
  { value: "hide", label: "Скрывать архивные" },
  { value: "show", label: "Показывать архивные" },
  { value: "only", label: "Только архивные" }
];
var ACTIVITY_LABELS = {
  agent: "идёт ход",
  jobs: "фоновая задача",
  subagent: "работает субагент",
  schedule: "активное напоминание"
};
function activityText(activity) {
  if (!Array.isArray(activity) || activity.length === 0) return "работа ещё идёт";
  return activity.map((item) => ACTIVITY_LABELS[item?.kind] ?? String(item?.kind ?? "работа")).join(", ");
}
var DEFAULT_WORKSPACE_TITLE = "default-workspace";
var DEFAULT_WORKSPACE_LABEL = "Рабочее пространство";
function messageOf(error) {
  return String(error?.message ?? error);
}
var snapshot = { status: "loading", error: null, groups: [] };
var listeners = /* @__PURE__ */ new Set();
var loading = false;
var saving = false;
var queued = null;
function publish(patch) {
  snapshot = { ...snapshot, ...patch };
  for (const listener of listeners) listener();
}
function subscribeGroups(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function readGroups() {
  return snapshot;
}
function resetStore() {
  listeners.clear();
  loading = false;
  saving = false;
  queued = null;
  snapshot = { status: "loading", error: null, groups: [] };
}
function normalizeGroup(raw, index) {
  const id = typeof raw?.id === "string" && raw.id !== "" ? raw.id : `group-${index + 1}`;
  const title = typeof raw?.title === "string" && raw.title.trim() !== "" ? raw.title.trim() : "Группа";
  const workspaceIds = Array.isArray(raw?.workspaceIds) ? [...new Set(raw.workspaceIds.filter((entry) => typeof entry === "string" && entry !== ""))] : [];
  return { id, title, workspaceIds, collapsed: raw?.collapsed === true };
}
function normalizeGroups(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = /* @__PURE__ */ new Set();
  const groups = [];
  raw.forEach((entry, index) => {
    const group = normalizeGroup(entry, index);
    if (seen.has(group.id)) return;
    seen.add(group.id);
    groups.push(group);
  });
  return groups;
}
function mergeGroups(hostGroups, localGroups) {
  const byId = new Map(hostGroups.map((group) => [group.id, group]));
  for (const group of localGroups) byId.set(group.id, group);
  return [...byId.values()];
}
async function loadGroups(force = false) {
  if (loading) return;
  if (snapshot.status === "ready" && !force) return;
  loading = true;
  publish({ status: "loading", error: null });
  try {
    const response = await fetch(API, { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const hostGroups = normalizeGroups(payload?.groups);
    const groups = force ? hostGroups : mergeGroups(hostGroups, snapshot.groups);
    publish({ status: "ready", groups, error: null });
  } catch (error) {
    publish({ status: "failed", error: `Не удалось загрузить группы: ${messageOf(error)}` });
  } finally {
    loading = false;
  }
}
function persist(groups) {
  queued = groups;
  if (!saving) void flush();
}
async function flush() {
  saving = true;
  try {
    while (queued !== null) {
      const next = queued;
      queued = null;
      try {
        const response = await fetch(API, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ version: 1, groups: next })
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (snapshot.error !== null) publish({ error: null });
      } catch (error) {
        publish({ error: `Не удалось сохранить группы: ${messageOf(error)}` });
      }
    }
  } finally {
    saving = false;
  }
}
function commitGroups(groups) {
  publish({ groups });
  persist(groups);
}
function newGroupId() {
  return `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
function formatAge(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  const delta = Date.now() - value;
  if (delta < 6e4) return "сейчас";
  if (delta < 36e5) return `${Math.floor(delta / 6e4)} мин`;
  if (delta < 864e5) return `${Math.floor(delta / 36e5)} ч`;
  const date = new Date(value);
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}`;
}
function workspaceTitle(workspace) {
  return workspace.title === DEFAULT_WORKSPACE_TITLE ? DEFAULT_WORKSPACE_LABEL : workspace.title;
}
function statusKind(status) {
  if (status === void 0 || status === null) return "";
  if (status.pendingInteraction !== void 0 && status.pendingInteraction !== null) return "waiting";
  if (status.running === true) return "running";
  if (status.completionUnread === true) return "done";
  return "";
}
function pendingText(interaction) {
  const kind = String(interaction?.kind ?? "");
  if (kind.includes("approval")) return "Ждёт подтверждения";
  if (kind.includes("plan")) return "План на проверке";
  return "Ждёт ответа";
}
function statusText(kind, interaction) {
  if (kind === "waiting") return pendingText(interaction);
  if (kind === "running") return "Выполняется";
  if (kind === "done") return "Готово, не прочитано";
  return "";
}
function Chevron({ open }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { className: "wg-chev", viewBox: "0 0 16 16", "aria-hidden": "true", width: "16", height: "16", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "path",
    {
      d: open ? "M4.5 6.5 8 10l3.5-3.5" : "M6.5 4.5 10 8l-3.5 3.5",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.5",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }
  ) });
}
function Dots() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: "14", height: "14", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "3.5", cy: "8", r: "1.3", fill: "currentColor" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "8", cy: "8", r: "1.3", fill: "currentColor" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12.5", cy: "8", r: "1.3", fill: "currentColor" })
  ] });
}
function Plus() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { viewBox: "0 0 16 16", width: "14", height: "14", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 3.5v9M3.5 8h9", fill: "none", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round" }) });
}
function ArchiveIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: "14", height: "14", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2 3.5h12v3H2zM3 6.5v6h10v-6", fill: "none", stroke: "currentColor", strokeWidth: "1.2", strokeLinejoin: "round" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 7.8v3.4M6.6 9.9 8 11.3l1.4-1.4", fill: "none", stroke: "currentColor", strokeWidth: "1.2", strokeLinecap: "round", strokeLinejoin: "round" })
  ] });
}
function RestoreIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: "14", height: "14", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2 3.5h12v3H2zM3 6.5v6h10v-6", fill: "none", stroke: "currentColor", strokeWidth: "1.2", strokeLinejoin: "round" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 11.2V7.8M6.6 9.1 8 7.7l1.4 1.4", fill: "none", stroke: "currentColor", strokeWidth: "1.2", strokeLinecap: "round", strokeLinejoin: "round" })
  ] });
}
function TrayIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: "15", height: "15", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2.5 3.5h11v3h-11zM3.5 6.5v6h9v-6", fill: "none", stroke: "currentColor", strokeWidth: "1.2", strokeLinejoin: "round" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6 9.5h4", fill: "none", stroke: "currentColor", strokeWidth: "1.2", strokeLinecap: "round" })
  ] });
}
function Folder() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { viewBox: "0 0 16 16", width: "15", height: "15", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "path",
    {
      d: "M1.75 4.25c0-.55.45-1 1-1h3.2c.36 0 .7.19.88.5l.55.93h5.87c.55 0 1 .45 1 1v6.07c0 .55-.45 1-1 1H2.75c-.55 0-1-.45-1-1V4.25Z",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.2",
      strokeLinejoin: "round"
    }
  ) });
}
var CSS = `
.wg-root{display:flex;flex-direction:column;flex:0 0 auto;min-height:0;max-height:100cqh;color:var(--dsw-alias-label-primary,inherit)}
.wg-header{display:flex;align-items:center;gap:2px;height:36px;padding:0 var(--dsh-sidebar-inline-padding,8px);flex:0 0 auto}
.wg-caption{flex:1 1 auto;min-width:0;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,inherit);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wg-icon{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;opacity:.7;cursor:pointer;font-size:12px;line-height:1}
.wg-icon:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14));opacity:1}
.wg-icon:disabled{opacity:.35;cursor:default;background:transparent}
.wg-icon:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#4c8dff);outline-offset:1px}
.wg-list{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 3px 16px}
.wg-row{position:relative;display:flex;align-items:center;gap:var(--dsh-sidebar-label-gap,6px);height:32px;padding:0 9px;border-radius:var(--dsw-radius-md,12px);cursor:pointer;user-select:none}
.wg-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.wg-row:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#4c8dff);outline-offset:-2px}
.wg-row.wg-group{font-weight:600}
.wg-row.wg-workspace{padding-left:21px}
.wg-row.wg-session{height:32px;padding-left:33px;font-size:13px;color:var(--dsw-alias-label-secondary,inherit)}
.wg-row.wg-session:hover{color:var(--dsw-alias-label-primary,inherit)}
.wg-row.wg-archived{opacity:.55}
.wg-row.wg-selected{background:color-mix(in srgb, var(--dsw-alias-state-business-primary,#4c8dff) 16%, transparent)}
.wg-row.wg-selected:hover{background:color-mix(in srgb, var(--dsw-alias-state-business-primary,#4c8dff) 22%, transparent)}
.wg-row.wg-workspace.wg-selected{background:color-mix(in srgb, var(--dsw-alias-state-business-primary,#4c8dff) 9%, transparent)}
.wg-dot{flex:0 0 8px;width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.28}
.wg-dot.wg-running{background:var(--dsw-alias-state-business-primary,#4c8dff);opacity:1;animation:wg-pulse 1.4s ease-in-out infinite}
.wg-dot.wg-waiting{background:#e0a33c;opacity:1}
.wg-dot.wg-done{background:#3fb96b;opacity:1}
.wg-session .wg-dot{margin-left:-3px}
@keyframes wg-pulse{0%,100%{opacity:.35}50%{opacity:1}}
@media (prefers-reduced-motion: reduce){.wg-dot.wg-running{animation:none;opacity:1}}
.wg-tag{flex:0 0 auto;padding:0 5px;border-radius:999px;font-size:10px;line-height:16px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.16));color:var(--dsw-alias-label-secondary,inherit)}
.wg-chev{flex:0 0 16px;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;opacity:.55}
.wg-glyph{flex:0 0 16px;display:inline-flex;align-items:center;justify-content:center;opacity:.6}
.wg-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wg-count{flex:0 0 auto;font-size:11px;font-weight:400;color:var(--dsw-alias-label-tertiary,inherit);opacity:.8}
.wg-age{flex:0 0 auto;font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);opacity:.8}
.wg-actions{display:flex;align-items:center;gap:2px;opacity:0;pointer-events:none;transition:opacity .08s}
.wg-row:hover .wg-actions,.wg-row:focus-within .wg-actions,.wg-row.wg-menu-open .wg-actions{opacity:1;pointer-events:auto}
@media (hover: none){.wg-actions{opacity:1;pointer-events:auto}}
.wg-rename{flex:1 1 auto;min-width:0;height:24px;padding:0 6px;border:1px solid var(--dsw-alias-border-l3,rgba(127,127,127,.4));border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-1,transparent);color:inherit;font:inherit;font-weight:inherit}
.wg-rename:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#4c8dff)}
.wg-panel{margin:2px 0 4px;padding:4px;border:1px solid var(--dsw-alias-border-l4,rgba(127,127,127,.2));border-radius:var(--dsw-radius-md,12px);background:var(--dsw-specific-sidebar-fill,transparent)}
.wg-item{display:block;width:100%;padding:6px 8px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wg-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.16))}
.wg-item.wg-danger{color:var(--dsw-alias-state-error-primary,#ff6b6b)}
.wg-item.wg-current{font-weight:600}
.wg-item.wg-current::after{content:" ✓"}
.wg-item.wg-sub{padding-left:18px;font-size:12.5px;opacity:.9}
.wg-sep{height:1px;margin:4px 2px;background:var(--dsw-alias-border-l4,rgba(127,127,127,.2))}
.wg-hint{padding:6px 6px 8px;font-size:12px;color:var(--dsw-alias-label-tertiary,inherit);opacity:.9;line-height:1.4}
.wg-question{padding:6px 8px;font-size:12px;line-height:1.4;color:var(--dsw-alias-label-secondary,inherit)}
.wg-alert{margin:4px 2px;padding:6px 8px;border-radius:var(--dsw-radius-sm,8px);background:color-mix(in srgb, var(--dsw-alias-state-error-primary,#ff6b6b) 14%, transparent);color:var(--dsw-alias-state-error-primary,#ff6b6b);font-size:12px;display:flex;align-items:flex-start;gap:6px}
.wg-alert button{margin-left:auto;border:0;background:transparent;color:inherit;cursor:pointer;font:inherit;opacity:.8}
.wg-empty{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:12px 8px;color:var(--dsw-alias-label-tertiary,inherit);font-size:12px}
.wg-link{padding:4px 8px;border:1px solid var(--dsw-alias-border-l3,rgba(127,127,127,.4));border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer}
.wg-link:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.16))}
.wg-rail{display:flex;flex-direction:column;align-items:center;gap:12px;padding:18px 10px 6px}
.wg-rail .wg-icon{width:36px;height:36px}
`;
function RenameField({ value, onChange, onCommit, onCancel }) {
  const cancelled = (0, import_react.useRef)(false);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "input",
    {
      className: "wg-rename",
      autoFocus: true,
      "aria-label": "Название",
      value,
      onClick: (event) => event.stopPropagation(),
      onChange: (event) => onChange(event.target.value),
      onKeyDown: (event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          onCommit();
        } else if (event.key === "Escape") {
          cancelled.current = true;
          onCancel();
        }
      },
      onBlur: () => {
        if (cancelled.current) return;
        onCommit();
      }
    }
  );
}
function SessionLine({
  sessionId,
  archived,
  selected,
  openSession,
  onArchive,
  onUnarchive,
  useSessions,
  useSessionStatus
}) {
  const summary = useSessions((state) => state.byId[sessionId]);
  const status = useSessionStatus((map) => map.get(sessionId));
  if (summary === void 0) return null;
  const label = summary.blank === true ? "Новый чат" : summary.displayTitle;
  const age = summary.blank === true ? "" : formatAge(summary.updatedAt);
  const kind = statusKind(status);
  const detail = statusText(kind, status?.pendingInteraction);
  const open = () => {
    if (!archived) openSession(sessionId);
  };
  const title = [label, archived ? "в архиве" : "", detail].filter(Boolean).join(" — ");
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "div",
    {
      className: `wg-row wg-session${archived ? " wg-archived" : ""}${selected === true ? " wg-selected" : ""}`,
      role: "button",
      tabIndex: 0,
      "aria-disabled": archived,
      "aria-current": selected === true ? "true" : void 0,
      title,
      onClick: open,
      onKeyDown: (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `wg-dot wg-${kind === "" ? "idle" : kind}`, "aria-hidden": "true" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-label", children: label }),
        archived && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-tag", children: "архив" }),
        kind !== "" && !archived && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-age", children: detail }),
        age !== "" && !archived && kind === "" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-age", children: age }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "wg-icon",
            title: archived ? "Вернуть из архива" : "В архив",
            "aria-label": archived ? "Вернуть из архива" : "В архив",
            onClick: (event) => {
              event.stopPropagation();
              if (archived) onUnarchive(sessionId);
              else onArchive(sessionId);
            },
            children: archived ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RestoreIcon, {}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArchiveIcon, {})
          }
        ) })
      ]
    }
  );
}
function WorkspaceLine({
  workspace,
  archivedSet,
  archiveFilter,
  expanded,
  useSessions,
  useSessionStatus,
  selectedSessionId,
  currentGroupId,
  containsSelected,
  onToggle,
  onNewSession,
  onOpenSession,
  onArchive,
  onUnarchive,
  menu,
  setMenu,
  editing,
  onEditStart,
  onEditChange,
  onEditCommit,
  onEditCancel,
  groups,
  onAssign,
  onDelete
}) {
  const sessions = workspace.sessionIds.filter((id) => {
    const isArchived = archivedSet.has(id);
    if (archiveFilter === "hide") return !isArchived;
    if (archiveFilter === "only") return isArchived;
    return true;
  });
  const aggregate = useSessionStatus((map) => {
    let running = false;
    let waiting = false;
    for (const id of workspace.sessionIds) {
      const status = map.get(id);
      if (status === void 0) continue;
      if (status.pendingInteraction !== void 0 && status.pendingInteraction !== null) waiting = true;
      else if (status.running === true) running = true;
    }
    return waiting ? "waiting" : running ? "running" : "";
  });
  const menuOpen = menu?.kind === "workspace" && menu.id === workspace.workspaceId;
  const isEditing = editing?.kind === "workspace" && editing.id === workspace.workspaceId;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "div",
      {
        className: `wg-row wg-workspace${menuOpen ? " wg-menu-open" : ""}${containsSelected === true ? " wg-selected" : ""}`,
        role: "button",
        tabIndex: 0,
        "aria-expanded": expanded,
        title: workspace.path,
        onClick: () => onToggle(workspace.workspaceId),
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onToggle(workspace.workspaceId);
          }
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chevron, { open: expanded }),
          isEditing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            RenameField,
            {
              value: editing.value,
              onChange: onEditChange,
              onCommit: onEditCommit,
              onCancel: onEditCancel
            }
          ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-label", children: workspaceTitle(workspace) }),
          aggregate !== "" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "span",
            {
              className: `wg-dot wg-${aggregate}`,
              title: aggregate === "waiting" ? "Внутри ждёт ответа" : "Внутри идёт работа"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "wg-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "wg-icon",
                title: "Новый чат",
                "aria-label": "Новый чат",
                onClick: (event) => {
                  event.stopPropagation();
                  onNewSession(workspace.workspaceId);
                },
                children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, {})
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "wg-icon",
                title: "Действия",
                "aria-label": "Действия",
                "data-wg-trigger": "",
                "aria-haspopup": "menu",
                "aria-expanded": menuOpen,
                onClick: (event) => {
                  event.stopPropagation();
                  setMenu(menuOpen ? null : {
                    kind: "workspace",
                    id: workspace.workspaceId,
                    sub: null,
                    current: currentGroupId
                  });
                },
                children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dots, {})
              }
            )
          ] })
        ]
      }
    ),
    menuOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "wg-panel", role: "menu", children: menu.sub === "assign" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-item wg-sub", role: "menuitem", onClick: () => setMenu({ ...menu, sub: null }), children: "← Назад" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: `wg-item wg-sub${menu.current === null ? " wg-current" : ""}`,
          role: "menuitem",
          onClick: () => {
            onAssign(workspace.workspaceId, null);
            setMenu(null);
          },
          children: "Без группы"
        }
      ),
      groups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: `wg-item wg-sub${menu.current === group.id ? " wg-current" : ""}`,
          role: "menuitem",
          onClick: () => {
            onAssign(workspace.workspaceId, group.id);
            setMenu(null);
          },
          children: group.title
        },
        group.id
      ))
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: "wg-item",
          role: "menuitem",
          onClick: () => {
            onEditStart(workspaceTitle(workspace));
            setMenu(null);
          },
          children: "Переименовать"
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-item", role: "menuitem", onClick: () => setMenu({ ...menu, sub: "assign" }), children: "Переместить в группу…" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "wg-sep" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: "wg-item wg-danger",
          role: "menuitem",
          onClick: () => {
            setMenu(null);
            onDelete(workspace.workspaceId);
          },
          children: "Убрать из списка…"
        }
      )
    ] }) }),
    expanded && sessions.map((sessionId) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      SessionLine,
      {
        sessionId,
        useSessionStatus,
        archived: archivedSet.has(sessionId),
        selected: selectedSessionId === sessionId,
        openSession: onOpenSession,
        onArchive,
        onUnarchive,
        useSessions
      },
      sessionId
    )),
    expanded && sessions.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "wg-hint", children: archiveFilter === "only" ? "В архиве здесь пусто" : "Чатов пока нет" })
  ] });
}
function WorkspaceGroups(props) {
  const {
    wide,
    expandSidebar,
    renderFactorySlot,
    useWorkspaces,
    useSessions,
    openSession,
    startSession,
    renameWorkspace,
    deleteWorkspace,
    archiveSession,
    unarchiveSession
  } = props;
  const useStatus = typeof props.useSessionStatus === "function" ? props.useSessionStatus : () => void 0;
  const usePanel = typeof props.usePanelInfo === "function" ? props.usePanelInfo : () => void 0;
  const useScroller = typeof props.useSectionScroller === "function" ? props.useSectionScroller : () => void 0;
  const sectionScroller = useScroller();
  const workspaces = useWorkspaces((state) => state.items);
  const archivedSessionIds = useWorkspaces((state) => state.archivedSessionIds);
  const sessionList = useSessions((state) => state);
  const panelActive = usePanel((info) => info?.activePanelId !== null && info?.activePanelId !== void 0) === true;
  const mainSessionId = panelActive ? void 0 : Object.values(sessionList.byId).find((summary) => (summary.retainedBy?.mainView ?? 0) > 0)?.id;
  const store = (0, import_react.useSyncExternalStore)(subscribeGroups, readGroups, readGroups);
  const [expanded, setExpanded] = (0, import_react.useState)({});
  const [menu, setMenu] = (0, import_react.useState)(null);
  const [editing, setEditing] = (0, import_react.useState)(null);
  const [draft, setDraft] = (0, import_react.useState)(null);
  const [confirm, setConfirm] = (0, import_react.useState)(null);
  const [archiveConfirm, setArchiveConfirm] = (0, import_react.useState)(null);
  const [pickerOpen, setPickerOpen] = (0, import_react.useState)(false);
  const [filterOpen, setFilterOpen] = (0, import_react.useState)(false);
  const [archiveFilter, setArchiveFilter] = (0, import_react.useState)(() => {
    try {
      const stored = localStorage.getItem(ARCHIVE_FILTER_KEY);
      return stored === "show" || stored === "only" ? stored : "hide";
    } catch {
      return "hide";
    }
  });
  const addRef = (0, import_react.useRef)(null);
  const editingRef = (0, import_react.useRef)(editing);
  editingRef.current = editing;
  const draftRef = (0, import_react.useRef)(draft);
  draftRef.current = draft;
  (0, import_react.useEffect)(() => {
    void loadGroups();
  }, []);
  (0, import_react.useEffect)(() => {
    if (menu === null && editing === null && confirm === null && !filterOpen) return void 0;
    const onPointerDown = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (menu !== null && target.closest(".wg-panel, [data-wg-trigger]") === null) setMenu(null);
      if (confirm !== null && target.closest(".wg-panel") === null) setConfirm(null);
      if (filterOpen && target.closest(".wg-panel, [data-wg-filter]") === null) setFilterOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setMenu(null);
      setEditing(null);
      setDraft(null);
      setConfirm(null);
      setFilterOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menu, editing, confirm, filterOpen]);
  const groups = store.groups;
  const known = (0, import_react.useMemo)(() => new Set(workspaces.map((item) => item.workspaceId)), [workspaces]);
  const assigned = (0, import_react.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    for (const group of groups) {
      for (const workspaceId of group.workspaceIds) {
        if (known.has(workspaceId) && !map.has(workspaceId)) map.set(workspaceId, group.id);
      }
    }
    return map;
  }, [groups, known]);
  const ungrouped = workspaces.filter((item) => !assigned.has(item.workspaceId));
  const archivedSet = (0, import_react.useMemo)(() => new Set(archivedSessionIds ?? []), [archivedSessionIds]);
  const changeArchiveFilter = (value) => {
    setArchiveFilter(value);
    setFilterOpen(false);
    try {
      localStorage.setItem(ARCHIVE_FILTER_KEY, value);
    } catch {
    }
  };
  const archiveOne = (sessionId) => {
    void Promise.resolve(archiveSession(sessionId)).catch((error) => {
      const refusal = error?.name === "WorkspaceArchiveError" ? error?.rpcError : void 0;
      if (refusal?.code === "workspace/session-active") {
        setArchiveConfirm({ sessionId, activity: refusal.details?.activity ?? [] });
        return;
      }
      publish({ error: `Не удалось отправить в архив: ${messageOf(error)}` });
    });
  };
  const stopAndArchiveOne = (sessionId) => {
    setArchiveConfirm(null);
    void Promise.resolve(archiveSession(sessionId, { stopActivity: true })).catch((error) => {
      publish({ error: `Не удалось отправить в архив: ${messageOf(error)}` });
    });
  };
  const unarchiveOne = (sessionId) => {
    void Promise.resolve(unarchiveSession(sessionId)).catch((error) => {
      publish({ error: `Не удалось вернуть из архива: ${messageOf(error)}` });
    });
  };
  const toggleExpanded = (workspaceId) => {
    setExpanded((current) => ({ ...current, [workspaceId]: current[workspaceId] !== true }));
  };
  const setGroupCollapsed = (id, collapsed) => {
    commitGroups(readGroups().groups.map((group) => group.id === id ? { ...group, collapsed } : group));
  };
  const startCreateGroup = () => {
    setDraft({ id: newGroupId() });
    setEditing({ kind: "draft", id: "draft", value: "Новая группа" });
    setMenu(null);
  };
  const finishEditing = (0, import_react.useCallback)(() => {
    const current = editingRef.current;
    if (current === null) return;
    editingRef.current = null;
    const title = current.value.trim();
    setEditing(null);
    if (current.kind === "draft") {
      const pending = draftRef.current;
      setDraft(null);
      if (pending === null) return;
      commitGroups([...readGroups().groups, {
        id: pending.id,
        title: title === "" ? "Группа" : title,
        workspaceIds: [],
        collapsed: false
      }]);
      return;
    }
    if (title === "") return;
    if (current.kind === "group") {
      commitGroups(readGroups().groups.map((group) => group.id === current.id ? { ...group, title } : group));
      return;
    }
    void Promise.resolve(renameWorkspace(current.id, title)).catch((error) => {
      publish({ error: `Не удалось переименовать: ${messageOf(error)}` });
    });
  }, [renameWorkspace]);
  const cancelEditing = (0, import_react.useCallback)(() => {
    const current = editingRef.current;
    editingRef.current = null;
    setEditing(null);
    if (current?.kind === "draft") setDraft(null);
  }, []);
  const deleteGroup = (id) => {
    commitGroups(readGroups().groups.filter((group) => group.id !== id));
    setMenu(null);
    setConfirm(null);
  };
  const assign = (workspaceId, groupId) => {
    const next = readGroups().groups.map((group) => ({
      ...group,
      workspaceIds: group.workspaceIds.filter((id) => id !== workspaceId)
    }));
    if (groupId !== null) {
      const index = next.findIndex((group) => group.id === groupId);
      if (index >= 0) {
        next[index] = {
          ...next[index],
          collapsed: false,
          workspaceIds: [...next[index].workspaceIds, workspaceId]
        };
      }
    }
    commitGroups(next);
  };
  const removeWorkspace = (workspaceId) => {
    commitGroups(readGroups().groups.map((group) => ({
      ...group,
      workspaceIds: group.workspaceIds.filter((id) => id !== workspaceId)
    })));
    setConfirm(null);
    void Promise.resolve(deleteWorkspace(workspaceId)).catch((error) => {
      publish({ error: `Не удалось убрать рабочее пространство: ${messageOf(error)}` });
    });
  };
  if (wide !== true) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-root", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "wg-rail", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-icon", title: "Рабочие пространства", "aria-label": "Рабочие пространства", onClick: expandSidebar, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, {}) }) })
    ] });
  }
  const loadingGroups = store.status === "loading" && groups.length === 0;
  const renderWorkspace = (workspace, currentGroupId) => {
    const isEditing = editing?.kind === "workspace" && editing.id === workspace.workspaceId;
    if (archiveFilter === "only") {
      const archivedHere = workspace.sessionIds.some((id) => archivedSet.has(id));
      if (!archivedHere) return null;
    }
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      WorkspaceLine,
      {
        workspace,
        archivedSet,
        archiveFilter,
        expanded: archiveFilter === "only" ? true : expanded[workspace.workspaceId] === true,
        useSessions,
        useSessionStatus: useStatus,
        selectedSessionId: mainSessionId,
        containsSelected: mainSessionId !== void 0 && workspace.sessionIds.includes(mainSessionId),
        currentGroupId,
        onToggle: toggleExpanded,
        onNewSession: (workspaceId) => {
          startSession(workspaceId, { clearPreviousDraft: false });
          expandSidebar();
        },
        onOpenSession: (sessionId) => {
          openSession(sessionId);
          expandSidebar();
        },
        onArchive: archiveOne,
        onUnarchive: unarchiveOne,
        menu: menu?.kind === "workspace" && menu.id === workspace.workspaceId ? menu : null,
        setMenu,
        editing: isEditing ? editing : null,
        onEditStart: (value) => setEditing({ kind: "workspace", id: workspace.workspaceId, value }),
        onEditChange: (value) => setEditing((current) => ({ ...current, value })),
        onEditCommit: finishEditing,
        onEditCancel: cancelEditing,
        groups,
        onAssign: assign,
        onDelete: (workspaceId) => setConfirm({ kind: "workspace", id: workspaceId })
      },
      workspace.workspaceId
    );
  };
  const confirmGroup = confirm?.kind === "group" ? groups.find((group) => group.id === confirm.id) : void 0;
  const confirmWorkspace = confirm?.kind === "workspace" ? workspaces.find((item) => item.workspaceId === confirm.id) : void 0;
  const ungroupedOpen = expanded[UNGROUPED] !== false;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-caption", children: "Группы" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: "wg-icon",
          title: "Новая группа",
          "aria-label": "Новая группа",
          disabled: store.status === "loading",
          onClick: startCreateGroup,
          children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, {})
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          ref: addRef,
          type: "button",
          className: "wg-icon",
          title: "Добавить рабочее пространство",
          "aria-label": "Добавить рабочее пространство",
          onClick: () => setPickerOpen(true),
          children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, {})
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: "wg-icon",
          "data-wg-filter": "",
          title: `Архив: ${ARCHIVE_FILTERS.find((entry) => entry.value === archiveFilter)?.label ?? ""}`,
          "aria-label": "Показ архива",
          "aria-haspopup": "menu",
          "aria-expanded": filterOpen,
          onClick: () => setFilterOpen((value) => !value),
          children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TrayIcon, {})
        }
      )
    ] }),
    filterOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "wg-panel", role: "menu", style: { margin: "0 6px 6px" }, children: ARCHIVE_FILTERS.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        role: "menuitem",
        className: `wg-item${archiveFilter === entry.value ? " wg-current" : ""}`,
        onClick: () => changeArchiveFilter(entry.value),
        children: entry.label
      },
      entry.value
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-list", ref: sectionScroller?.bindScrollerRef, children: [
      store.error !== null && store.status !== "failed" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-alert", role: "alert", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: store.error }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            title: "Закрыть",
            "aria-label": "Закрыть",
            onClick: () => publish({ error: null }),
            children: "×"
          }
        )
      ] }),
      store.status === "failed" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-empty", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Группы не загрузились." }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-link", onClick: () => {
          void loadGroups(true);
        }, children: "Повторить" })
      ] }),
      loadingGroups && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "wg-hint", children: "Загружаю группы…" }),
      groups.map((group) => {
        const members = group.workspaceIds.map((id) => workspaces.find((item) => item.workspaceId === id)).filter((item) => item !== void 0 && assigned.get(item.workspaceId) === group.id);
        const menuOpen = menu?.kind === "group" && menu.id === group.id;
        const isEditing = editing?.kind === "group" && editing.id === group.id;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "div",
            {
              className: `wg-row wg-group${menuOpen ? " wg-menu-open" : ""}`,
              role: "button",
              tabIndex: 0,
              "aria-expanded": group.collapsed !== true,
              onClick: () => setGroupCollapsed(group.id, group.collapsed !== true),
              onKeyDown: (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setGroupCollapsed(group.id, group.collapsed !== true);
                }
              },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chevron, { open: group.collapsed !== true }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-glyph", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, {}) }),
                isEditing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  RenameField,
                  {
                    value: editing.value,
                    onChange: (value) => setEditing((current) => ({ ...current, value })),
                    onCommit: finishEditing,
                    onCancel: cancelEditing
                  }
                ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-label", children: group.title }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-count", children: members.length }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "wg-icon",
                    title: "Действия",
                    "aria-label": "Действия группы",
                    "data-wg-trigger": "",
                    "aria-haspopup": "menu",
                    "aria-expanded": menuOpen,
                    onClick: (event) => {
                      event.stopPropagation();
                      setMenu(menuOpen ? null : { kind: "group", id: group.id, sub: null });
                    },
                    children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dots, {})
                  }
                ) })
              ]
            }
          ),
          menuOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-panel", role: "menu", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "wg-item",
                role: "menuitem",
                onClick: () => {
                  setEditing({ kind: "group", id: group.id, value: group.title });
                  setMenu(null);
                },
                children: "Переименовать"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "wg-sep" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "wg-item wg-danger",
                role: "menuitem",
                onClick: () => {
                  setMenu(null);
                  setConfirm({ kind: "group", id: group.id });
                },
                children: "Удалить группу…"
              }
            )
          ] }),
          group.collapsed !== true && members.map((workspace) => renderWorkspace(workspace, group.id))
        ] }, group.id);
      }),
      draft !== null && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-row wg-group", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chevron, { open: true }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-glyph", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, {}) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          RenameField,
          {
            value: editing?.value ?? "",
            onChange: (value) => setEditing((current) => ({ ...current, value })),
            onCommit: finishEditing,
            onCancel: cancelEditing
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-count", children: "0" })
      ] }),
      groups.length > 0 && ungrouped.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "div",
        {
          className: "wg-row wg-group",
          role: "button",
          tabIndex: 0,
          "aria-expanded": ungroupedOpen,
          onClick: () => setExpanded((current) => ({ ...current, [UNGROUPED]: current[UNGROUPED] === false })),
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setExpanded((current) => ({ ...current, [UNGROUPED]: current[UNGROUPED] === false }));
            }
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chevron, { open: ungroupedOpen }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-glyph", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, {}) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-label", children: "Без группы" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-count", children: ungrouped.length })
          ]
        }
      ),
      (groups.length === 0 || ungroupedOpen) && ungrouped.map((workspace) => renderWorkspace(workspace, null)),
      workspaces.length === 0 && store.status === "ready" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-empty", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Рабочих пространств пока нет." }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-link", onClick: () => setPickerOpen(true), children: "Добавить рабочее пространство" })
      ] }),
      archivedSet.size > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "div",
        {
          className: "wg-row wg-group",
          role: "button",
          tabIndex: 0,
          title: archiveFilter === "only" ? "Показать обычные чаты" : "Показать только архивные чаты",
          onClick: () => changeArchiveFilter(archiveFilter === "only" ? "hide" : "only"),
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              changeArchiveFilter(archiveFilter === "only" ? "hide" : "only");
            }
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-glyph", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TrayIcon, {}) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-label", children: "Архив" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "wg-count", children: archivedSet.size })
          ]
        }
      ),
      groups.length === 0 && draft === null && workspaces.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "wg-hint", children: "Папка в шапке создаёт группу. Затем «…» у рабочего пространства → «Переместить в группу…»." }),
      confirmWorkspace !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-panel", role: "dialog", "aria-label": "Убрать рабочее пространство", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-question", children: [
          "Убрать «",
          workspaceTitle(confirmWorkspace),
          "» из списка? Папка и история чатов останутся на диске."
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-item wg-danger", onClick: () => removeWorkspace(confirmWorkspace.workspaceId), children: "Убрать из списка" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-item", onClick: () => setConfirm(null), children: "Отмена" })
      ] }),
      archiveConfirm !== null && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-panel", role: "dialog", "aria-label": "Остановить и архивировать", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-question", children: [
          "В сессии ещё идёт работа: ",
          activityText(archiveConfirm.activity),
          ". Остановить её и отправить сессию в архив?"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "wg-item wg-danger",
            onClick: () => stopAndArchiveOne(archiveConfirm.sessionId),
            children: "Остановить и в архив"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-item", onClick: () => setArchiveConfirm(null), children: "Отмена" })
      ] }),
      confirmGroup !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-panel", role: "dialog", "aria-label": "Удалить группу", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-question", children: [
          "Удалить группу «",
          confirmGroup.title,
          "»? Её рабочие пространства перейдут в «Без группы»."
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-item wg-danger", onClick: () => deleteGroup(confirmGroup.id), children: "Удалить группу" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "wg-item", onClick: () => setConfirm(null), children: "Отмена" })
      ] })
    ] }),
    typeof renderFactorySlot === "function" && renderFactorySlot("workspace.picker", {
      open: pickerOpen,
      anchorRef: addRef,
      selectedId: void 0,
      onPick: (workspaceId) => {
        setPickerOpen(false);
        expandSidebar();
        startSession(workspaceId, { clearPreviousDraft: false });
      },
      onClose: () => setPickerOpen(false)
    })
  ] });
}
var GroupsBoundary = class extends import_react.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error("[dsh-workspace-groups] grouped browser failed:", error);
  }
  render() {
    if (this.state.error !== null) {
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-root", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "wg-alert", role: "alert", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "Группы не загрузились: ",
            messageOf(this.state.error)
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: () => window.location.reload(), children: "Перезагрузить" })
        ] })
      ] });
    }
    return this.props.children;
  }
};
function WorkspaceGroupsEntry(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupsBoundary, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WorkspaceGroups, { ...props }) });
}
function apply(ctx) {
  const workspaces = ctx.get("workspaces");
  const uiWorkspace = ctx.get("uiWorkspace");
  const injected = () => ({
    openSession: (sessionId) => uiWorkspace.openSession(sessionId),
    startSession: (workspaceId, options) => uiWorkspace.startSession(workspaceId, options),
    renameWorkspace: (workspaceId, title) => workspaces.rename(workspaceId, title),
    deleteWorkspace: (workspaceId) => workspaces.delete(workspaceId),
    archiveSession: (sessionId, options) => uiWorkspace.archiveSession(sessionId, options),
    unarchiveSession: (sessionId) => uiWorkspace.unarchiveSession(sessionId)
  });
  ctx.effect(() => () => resetStore(), "workspace-groups: group store lifetime");
  ctx.slots.inject("sidebar.workspaces", () => ctx.slots.register(
    {
      name: "sidebar.workspaces",
      // A lower priority shadows ui-workspace's browser: the lowest renders.
      priority: -10,
      inject: injected
    },
    WorkspaceGroupsEntry
  ));
}
return module.exports; } });
