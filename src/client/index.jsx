/**
 * dsh-workspace-groups — browser half.
 *
 * The sidebar's workspace region, regrouped. Named groups hold workspaces; a
 * workspace belongs to at most one group; whatever is left shows under
 * "Без группы". Nothing else is added: no statistics, no extra panels.
 *
 * It registers into the `sidebar.workspaces` hole at a lower priority than
 * ui-workspace's browser, so it shadows that browser while keeping the rest of
 * the workspace plugin (the reusable picker Factory, the navigation service,
 * other plugins' overlays).
 */
import { Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

/** Stable cordis plugin name. */
export const name = 'workspace-groups'

/** Services the browser half composes with. */
export const inject = ['slots', 'workspaces', 'sessions', 'uiWorkspace']

/** Host route owned by the package's Host half. */
const API = '/api/workspace-groups'

/** Collapse key for the section that has no group. */
const UNGROUPED = '§ungrouped'

/** Browser-persisted archive visibility. */
const ARCHIVE_FILTER_KEY = 'dsh.workspaceGroups.archivedFilter'

/** The three archive views, in menu order. */
const ARCHIVE_FILTERS = [
  { value: 'hide', label: 'Скрывать архивные' },
  { value: 'show', label: 'Показывать архивные' },
  { value: 'only', label: 'Только архивные' },
]

/** Human text for a running-work refusal family. */
const ACTIVITY_LABELS = {
  agent: 'идёт ход',
  jobs: 'фоновая задача',
  subagent: 'работает субагент',
  schedule: 'активное напоминание',
}

/** Describe the work a Host refusal reported. */
function activityText(activity) {
  if (!Array.isArray(activity) || activity.length === 0) return 'работа ещё идёт'
  return activity.map(item => ACTIVITY_LABELS[item?.kind] ?? String(item?.kind ?? 'работа')).join(', ')
}

/** Stored title of the first-use Workspace; the sidebar localizes it. */
const DEFAULT_WORKSPACE_TITLE = 'default-workspace'

/** Localized label used instead of the first-use Workspace's stored title. */
const DEFAULT_WORKSPACE_LABEL = 'Рабочее пространство'

/** Human text for a failure. */
function messageOf(error) {
  return String(error?.message ?? error)
}

/* ------------------------------------------------------------------ *
 * Durable group state (Host-backed, mirrored in one module store)
 * ------------------------------------------------------------------ */

let snapshot = { status: 'loading', error: null, groups: [] }
const listeners = new Set()
let loading = false
let saving = false
let queued = null

/** Publish a partial snapshot; `useSyncExternalStore` needs a fresh object. */
function publish(patch) {
  snapshot = { ...snapshot, ...patch }
  for (const listener of listeners) listener()
}

/** Subscribe the rendering tree to the group store. */
function subscribeGroups(listener) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Read the current group store snapshot. */
function readGroups() {
  return snapshot
}

/** Drop module state when the plugin is disposed or hot-replaced. */
function resetStore() {
  listeners.clear()
  loading = false
  saving = false
  queued = null
  snapshot = { status: 'loading', error: null, groups: [] }
}

/** One stored group, with every field the browser relies on. */
function normalizeGroup(raw, index) {
  const id = typeof raw?.id === 'string' && raw.id !== '' ? raw.id : `group-${index + 1}`
  const title = typeof raw?.title === 'string' && raw.title.trim() !== '' ? raw.title.trim() : 'Группа'
  const workspaceIds = Array.isArray(raw?.workspaceIds)
    ? [...new Set(raw.workspaceIds.filter(entry => typeof entry === 'string' && entry !== ''))]
    : []
  return { id, title, workspaceIds, collapsed: raw?.collapsed === true }
}

/** Coerce a Host payload into groups with unique ids. */
function normalizeGroups(raw) {
  if (!Array.isArray(raw)) return []
  const seen = new Set()
  const groups = []
  raw.forEach((entry, index) => {
    const group = normalizeGroup(entry, index)
    if (seen.has(group.id)) return
    seen.add(group.id)
    groups.push(group)
  })
  return groups
}

/** Host order wins for known ids; groups created while loading are kept. */
function mergeGroups(hostGroups, localGroups) {
  const byId = new Map(hostGroups.map(group => [group.id, group]))
  for (const group of localGroups) byId.set(group.id, group)
  return [...byId.values()]
}

/** Load the Host state; a failed load stays retryable. */
async function loadGroups(force = false) {
  if (loading) return
  if (snapshot.status === 'ready' && !force) return
  loading = true
  publish({ status: 'loading', error: null })
  try {
    const response = await fetch(API, { headers: { accept: 'application/json' } })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const payload = await response.json()
    const hostGroups = normalizeGroups(payload?.groups)
    // A group created while the request was in flight must survive the merge.
    const groups = force ? hostGroups : mergeGroups(hostGroups, snapshot.groups)
    publish({ status: 'ready', groups, error: null })
  } catch (error) {
    publish({ status: 'failed', error: `Не удалось загрузить группы: ${messageOf(error)}` })
  } finally {
    loading = false
  }
}

/** Persist the given groups; one PUT in flight, the newest state wins. */
function persist(groups) {
  queued = groups
  if (!saving) void flush()
}

/** Drain the queue: every finished write sends whatever changed meanwhile. */
async function flush() {
  saving = true
  try {
    while (queued !== null) {
      const next = queued
      queued = null
      try {
        const response = await fetch(API, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ version: 1, groups: next }),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        if (snapshot.error !== null) publish({ error: null })
      } catch (error) {
        publish({ error: `Не удалось сохранить группы: ${messageOf(error)}` })
      }
    }
  } finally {
    saving = false
  }
}

/** Replace the groups and queue a write. */
function commitGroups(groups) {
  publish({ groups })
  persist(groups)
}

/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */

/** New unique group id. */
function newGroupId() {
  return `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

/** "сейчас", "5 мин", "3 ч", "12.11". */
function formatAge(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  const delta = Date.now() - value
  if (delta < 60_000) return 'сейчас'
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)} мин`
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)} ч`
  const date = new Date(value)
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** Display title: the first-use Workspace keeps its localized name. */
function workspaceTitle(workspace) {
  return workspace.title === DEFAULT_WORKSPACE_TITLE ? DEFAULT_WORKSPACE_LABEL : workspace.title
}

/** Coarse status of one chat: waiting, running, finished-unread, or none. */
function statusKind(status) {
  if (status === undefined || status === null) return ''
  if (status.pendingInteraction !== undefined && status.pendingInteraction !== null) return 'waiting'
  if (status.running === true) return 'running'
  if (status.completionUnread === true) return 'done'
  return ''
}

/** Human text for a pending interaction. */
function pendingText(interaction) {
  const kind = String(interaction?.kind ?? '')
  if (kind.includes('approval')) return 'Ждёт подтверждения'
  if (kind.includes('plan')) return 'План на проверке'
  return 'Ждёт ответа'
}

/** Human text for one row status. */
function statusText(kind, interaction) {
  if (kind === 'waiting') return pendingText(interaction)
  if (kind === 'running') return 'Выполняется'
  if (kind === 'done') return 'Готово, не прочитано'
  return ''
}

/** Chevron that points right when closed and down when open. */
function Chevron({ open }) {
  return (
    <svg className="wg-chev" viewBox="0 0 16 16" aria-hidden="true" width="16" height="16">
      <path
        d={open ? 'M4.5 6.5 8 10l3.5-3.5' : 'M6.5 4.5 10 8l-3.5 3.5'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Three dots for a row action. */
function Dots() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <circle cx="3.5" cy="8" r="1.3" fill="currentColor" />
      <circle cx="8" cy="8" r="1.3" fill="currentColor" />
      <circle cx="12.5" cy="8" r="1.3" fill="currentColor" />
    </svg>
  )
}

/** Plus glyph. */
function Plus() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** Archive box glyph (send to archive). */
function ArchiveIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M2 3.5h12v3H2zM3 6.5v6h10v-6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M8 7.8v3.4M6.6 9.9 8 11.3l1.4-1.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Restore glyph (bring back from the archive). */
function RestoreIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M2 3.5h12v3H2zM3 6.5v6h10v-6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M8 11.2V7.8M6.6 9.1 8 7.7l1.4 1.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Archive filter glyph. */
function TrayIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <path d="M2.5 3.5h11v3h-11zM3.5 6.5v6h9v-6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M6 9.5h4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

/** Folder glyph. */
function Folder() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <path
        d="M1.75 4.25c0-.55.45-1 1-1h3.2c.36 0 .7.19.88.5l.55.93h5.87c.55 0 1 .45 1 1v6.07c0 .55-.45 1-1 1H2.75c-.55 0-1-.45-1-1V4.25Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

const CSS = `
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
`

/* ------------------------------------------------------------------ *
 * Rows
 * ------------------------------------------------------------------ */

/**
 * Inline name field. Enter and blur commit; Escape cancels without committing.
 */
function RenameField({ value, onChange, onCommit, onCancel }) {
  const cancelled = useRef(false)
  return (
    <input
      className="wg-rename"
      autoFocus
      aria-label="Название"
      value={value}
      onClick={event => event.stopPropagation()}
      onChange={event => onChange(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') {
          event.preventDefault()
          onCommit()
        } else if (event.key === 'Escape') {
          cancelled.current = true
          onCancel()
        }
      }}
      onBlur={() => {
        if (cancelled.current) return
        onCommit()
      }}
    />
  )
}

/**
 * One session line; its own subscription keeps the list cheap. The hover
 * button sends the chat to the archive or brings it back; an archived chat
 * cannot be opened until it is restored.
 */
function SessionLine({
  sessionId, archived, selected, openSession, onArchive, onUnarchive, useSessions, useSessionStatus,
}) {
  const summary = useSessions(state => state.byId[sessionId])
  const status = useSessionStatus(map => map.get(sessionId))
  if (summary === undefined) return null
  const label = summary.blank === true ? 'Новый чат' : summary.displayTitle
  const age = summary.blank === true ? '' : formatAge(summary.updatedAt)
  const kind = statusKind(status)
  const detail = statusText(kind, status?.pendingInteraction)
  const open = () => { if (!archived) openSession(sessionId) }
  const title = [label, archived ? 'в архиве' : '', detail].filter(Boolean).join(' — ')
  return (
    <div
      className={`wg-row wg-session${archived ? ' wg-archived' : ''}${selected === true ? ' wg-selected' : ''}`}
      role="button"
      tabIndex={0}
      aria-disabled={archived}
      aria-current={selected === true ? 'true' : undefined}
      title={title}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          open()
        }
      }}
    >
      <span className={`wg-dot wg-${kind === '' ? 'idle' : kind}`} aria-hidden="true" />
      <span className="wg-label">{label}</span>
      {archived && <span className="wg-tag">архив</span>}
      {kind !== '' && !archived && <span className="wg-age">{detail}</span>}
      {age !== '' && !archived && kind === '' && <span className="wg-age">{age}</span>}
      <span className="wg-actions">
        <button
          type="button"
          className="wg-icon"
          title={archived ? 'Вернуть из архива' : 'В архив'}
          aria-label={archived ? 'Вернуть из архива' : 'В архив'}
          onClick={(event) => {
            event.stopPropagation()
            if (archived) onUnarchive(sessionId)
            else onArchive(sessionId)
          }}
        >
          {archived ? <RestoreIcon /> : <ArchiveIcon />}
        </button>
      </span>
    </div>
  )
}

/** One workspace line: expand/collapse, new chat, and its own menu. */
function WorkspaceLine({
  workspace, archivedSet, archiveFilter, expanded, useSessions, useSessionStatus, selectedSessionId, currentGroupId, containsSelected,
  onToggle, onNewSession, onOpenSession, onArchive, onUnarchive,
  menu, setMenu, editing, onEditStart,
  onEditChange, onEditCommit, onEditCancel, groups, onAssign, onDelete,
}) {
  const sessions = workspace.sessionIds.filter((id) => {
    const isArchived = archivedSet.has(id)
    if (archiveFilter === 'hide') return !isArchived
    if (archiveFilter === 'only') return isArchived
    return true
  })
  const aggregate = useSessionStatus((map) => {
    let running = false
    let waiting = false
    for (const id of workspace.sessionIds) {
      const status = map.get(id)
      if (status === undefined) continue
      if (status.pendingInteraction !== undefined && status.pendingInteraction !== null) waiting = true
      else if (status.running === true) running = true
    }
    return waiting ? 'waiting' : running ? 'running' : ''
  })
  const menuOpen = menu?.kind === 'workspace' && menu.id === workspace.workspaceId
  const isEditing = editing?.kind === 'workspace' && editing.id === workspace.workspaceId
  return (
    <>
      <div
        className={`wg-row wg-workspace${menuOpen ? ' wg-menu-open' : ''}${containsSelected === true ? ' wg-selected' : ''}`}
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        title={workspace.path}
        onClick={() => onToggle(workspace.workspaceId)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onToggle(workspace.workspaceId)
          }
        }}
      >
        <Chevron open={expanded} />
        {isEditing ? (
          <RenameField
            value={editing.value}
            onChange={onEditChange}
            onCommit={onEditCommit}
            onCancel={onEditCancel}
          />
        ) : (
          <span className="wg-label">{workspaceTitle(workspace)}</span>
        )}
        {aggregate !== '' && (
          <span
            className={`wg-dot wg-${aggregate}`}
            title={aggregate === 'waiting' ? 'Внутри ждёт ответа' : 'Внутри идёт работа'}
          />
        )}
        <span className="wg-actions">
          <button
            type="button"
            className="wg-icon"
            title="Новый чат"
            aria-label="Новый чат"
            onClick={(event) => { event.stopPropagation(); onNewSession(workspace.workspaceId) }}
          >
            <Plus />
          </button>
          <button
            type="button"
            className="wg-icon"
            title="Действия"
            aria-label="Действия"
            data-wg-trigger=""
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(event) => {
              event.stopPropagation()
              setMenu(menuOpen ? null : {
                kind: 'workspace', id: workspace.workspaceId, sub: null, current: currentGroupId,
              })
            }}
          >
            <Dots />
          </button>
        </span>
      </div>
      {menuOpen && (
        <div className="wg-panel" role="menu">
          {menu.sub === 'assign' ? (
            <>
              <button type="button" className="wg-item wg-sub" role="menuitem" onClick={() => setMenu({ ...menu, sub: null })}>
                ← Назад
              </button>
              <button
                type="button"
                className={`wg-item wg-sub${menu.current === null ? ' wg-current' : ''}`}
                role="menuitem"
                onClick={() => { onAssign(workspace.workspaceId, null); setMenu(null) }}
              >
                Без группы
              </button>
              {groups.map(group => (
                <button
                  key={group.id}
                  type="button"
                  className={`wg-item wg-sub${menu.current === group.id ? ' wg-current' : ''}`}
                  role="menuitem"
                  onClick={() => { onAssign(workspace.workspaceId, group.id); setMenu(null) }}
                >
                  {group.title}
                </button>
              ))}
            </>
          ) : (
            <>
              <button
                type="button"
                className="wg-item"
                role="menuitem"
                onClick={() => { onEditStart(workspaceTitle(workspace)); setMenu(null) }}
              >
                Переименовать
              </button>
              <button type="button" className="wg-item" role="menuitem" onClick={() => setMenu({ ...menu, sub: 'assign' })}>
                Переместить в группу…
              </button>
              <div className="wg-sep" />
              <button
                type="button"
                className="wg-item wg-danger"
                role="menuitem"
                onClick={() => { setMenu(null); onDelete(workspace.workspaceId) }}
              >
                Убрать из списка…
              </button>
            </>
          )}
        </div>
      )}
      {expanded && sessions.map(sessionId => (
        <SessionLine
          key={sessionId}
          sessionId={sessionId}
          useSessionStatus={useSessionStatus}
          archived={archivedSet.has(sessionId)}
          selected={selectedSessionId === sessionId}
          openSession={onOpenSession}
          onArchive={onArchive}
          onUnarchive={onUnarchive}
          useSessions={useSessions}
        />
      ))}
      {expanded && sessions.length === 0 && (
        <div className="wg-hint">
          {archiveFilter === 'only' ? 'В архиве здесь пусто' : 'Чатов пока нет'}
        </div>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ *
 * The browsing region
 * ------------------------------------------------------------------ */

/** The grouped workspace browser. */
function WorkspaceGroups(props) {
  const {
    wide, expandSidebar, renderFactorySlot, useWorkspaces, useSessions,
    openSession, startSession, renameWorkspace, deleteWorkspace,
    archiveSession, unarchiveSession,
  } = props
  // Standard hooks arrive as props; call each one unconditionally.
  const useStatus = typeof props.useSessionStatus === 'function' ? props.useSessionStatus : () => undefined
  const usePanel = typeof props.usePanelInfo === 'function' ? props.usePanelInfo : () => undefined
  // Call the owner's hook unconditionally: hook order must never depend on a prop.
  const useScroller = typeof props.useSectionScroller === 'function' ? props.useSectionScroller : () => undefined
  const sectionScroller = useScroller()
  const workspaces = useWorkspaces(state => state.items)
  const archivedSessionIds = useWorkspaces(state => state.archivedSessionIds)
  const sessionList = useSessions(state => state)
  const panelActive = usePanel(info => info?.activePanelId !== null && info?.activePanelId !== undefined) === true
  // The chat the main view holds, exactly as the shipped browser decides it.
  const mainSessionId = panelActive
    ? undefined
    : Object.values(sessionList.byId).find(summary => (summary.retainedBy?.mainView ?? 0) > 0)?.id
  const store = useSyncExternalStore(subscribeGroups, readGroups, readGroups)
  const [expanded, setExpanded] = useState({})
  const [menu, setMenu] = useState(null)
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [archiveConfirm, setArchiveConfirm] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [archiveFilter, setArchiveFilter] = useState(() => {
    try {
      const stored = localStorage.getItem(ARCHIVE_FILTER_KEY)
      return stored === 'show' || stored === 'only' ? stored : 'hide'
    } catch {
      return 'hide'
    }
  })
  const addRef = useRef(null)
  const editingRef = useRef(editing)
  editingRef.current = editing
  const draftRef = useRef(draft)
  draftRef.current = draft

  useEffect(() => { void loadGroups() }, [])

  // Menus close on Escape and on a press outside the menu or its trigger.
  useEffect(() => {
    if (menu === null && editing === null && confirm === null && !filterOpen) return undefined
    const onPointerDown = (event) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (menu !== null && target.closest('.wg-panel, [data-wg-trigger]') === null) setMenu(null)
      if (confirm !== null && target.closest('.wg-panel') === null) setConfirm(null)
      if (filterOpen && target.closest('.wg-panel, [data-wg-filter]') === null) setFilterOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      setMenu(null)
      setEditing(null)
      setDraft(null)
      setConfirm(null)
      setFilterOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menu, editing, confirm, filterOpen])

  const groups = store.groups
  const known = useMemo(() => new Set(workspaces.map(item => item.workspaceId)), [workspaces])
  const assigned = useMemo(() => {
    const map = new Map()
    for (const group of groups) {
      for (const workspaceId of group.workspaceIds) {
        if (known.has(workspaceId) && !map.has(workspaceId)) map.set(workspaceId, group.id)
      }
    }
    return map
  }, [groups, known])
  const ungrouped = workspaces.filter(item => !assigned.has(item.workspaceId))
  const archivedSet = useMemo(() => new Set(archivedSessionIds ?? []), [archivedSessionIds])

  const changeArchiveFilter = (value) => {
    setArchiveFilter(value)
    setFilterOpen(false)
    try { localStorage.setItem(ARCHIVE_FILTER_KEY, value) } catch { /* private mode */ }
  }

  /** Send one chat to the archive; running work asks before it is stopped. */
  const archiveOne = (sessionId) => {
    void Promise.resolve(archiveSession(sessionId)).catch((error) => {
      const refusal = error?.name === 'WorkspaceArchiveError' ? error?.rpcError : undefined
      if (refusal?.code === 'workspace/session-active') {
        setArchiveConfirm({ sessionId, activity: refusal.details?.activity ?? [] })
        return
      }
      publish({ error: `Не удалось отправить в архив: ${messageOf(error)}` })
    })
  }

  /** Stop what still runs, then archive; the Host gates the write on the archive. */
  const stopAndArchiveOne = (sessionId) => {
    setArchiveConfirm(null)
    void Promise.resolve(archiveSession(sessionId, { stopActivity: true })).catch((error) => {
      publish({ error: `Не удалось отправить в архив: ${messageOf(error)}` })
    })
  }

  const unarchiveOne = (sessionId) => {
    void Promise.resolve(unarchiveSession(sessionId)).catch((error) => {
      publish({ error: `Не удалось вернуть из архива: ${messageOf(error)}` })
    })
  }

  const toggleExpanded = (workspaceId) => {
    setExpanded(current => ({ ...current, [workspaceId]: current[workspaceId] !== true }))
  }

  const setGroupCollapsed = (id, collapsed) => {
    commitGroups(readGroups().groups.map(group => (group.id === id ? { ...group, collapsed } : group)))
  }

  const startCreateGroup = () => {
    setDraft({ id: newGroupId() })
    setEditing({ kind: 'draft', id: 'draft', value: 'Новая группа' })
    setMenu(null)
  }

  const finishEditing = useCallback(() => {
    const current = editingRef.current
    if (current === null) return
    // Clear the ref before the state update: an unmounting input fires blur
    // after Enter, and a second commit would duplicate a group.
    editingRef.current = null
    const title = current.value.trim()
    setEditing(null)
    if (current.kind === 'draft') {
      const pending = draftRef.current
      setDraft(null)
      if (pending === null) return
      commitGroups([...readGroups().groups, {
        id: pending.id,
        title: title === '' ? 'Группа' : title,
        workspaceIds: [],
        collapsed: false,
      }])
      return
    }
    if (title === '') return
    if (current.kind === 'group') {
      commitGroups(readGroups().groups.map(group => (group.id === current.id ? { ...group, title } : group)))
      return
    }
    void Promise.resolve(renameWorkspace(current.id, title)).catch((error) => {
      publish({ error: `Не удалось переименовать: ${messageOf(error)}` })
    })
  }, [renameWorkspace])

  const cancelEditing = useCallback(() => {
    const current = editingRef.current
    editingRef.current = null
    setEditing(null)
    if (current?.kind === 'draft') setDraft(null)
  }, [])

  const deleteGroup = (id) => {
    commitGroups(readGroups().groups.filter(group => group.id !== id))
    setMenu(null)
    setConfirm(null)
  }

  const assign = (workspaceId, groupId) => {
    const next = readGroups().groups.map(group => ({
      ...group,
      workspaceIds: group.workspaceIds.filter(id => id !== workspaceId),
    }))
    if (groupId !== null) {
      const index = next.findIndex(group => group.id === groupId)
      if (index >= 0) {
        // Put the workspace where the user can see it: the target group opens.
        next[index] = {
          ...next[index],
          collapsed: false,
          workspaceIds: [...next[index].workspaceIds, workspaceId],
        }
      }
    }
    commitGroups(next)
  }

  const removeWorkspace = (workspaceId) => {
    commitGroups(readGroups().groups.map(group => ({
      ...group,
      workspaceIds: group.workspaceIds.filter(id => id !== workspaceId),
    })))
    setConfirm(null)
    void Promise.resolve(deleteWorkspace(workspaceId)).catch((error) => {
      publish({ error: `Не удалось убрать рабочее пространство: ${messageOf(error)}` })
    })
  }

  if (wide !== true) {
    return (
      <div className="wg-root">
        <style>{CSS}</style>
        <div className="wg-rail">
          <button type="button" className="wg-icon" title="Рабочие пространства" aria-label="Рабочие пространства" onClick={expandSidebar}>
            <Folder />
          </button>
        </div>
      </div>
    )
  }

  const loadingGroups = store.status === 'loading' && groups.length === 0

  const renderWorkspace = (workspace, currentGroupId) => {
    const isEditing = editing?.kind === 'workspace' && editing.id === workspace.workspaceId
    if (archiveFilter === 'only') {
      const archivedHere = workspace.sessionIds.some(id => archivedSet.has(id))
      if (!archivedHere) return null
    }
    return (
      <WorkspaceLine
        key={workspace.workspaceId}
        workspace={workspace}
        archivedSet={archivedSet}
        archiveFilter={archiveFilter}
        expanded={archiveFilter === 'only' ? true : expanded[workspace.workspaceId] === true}
        useSessions={useSessions}
        useSessionStatus={useStatus}
        selectedSessionId={mainSessionId}
        containsSelected={mainSessionId !== undefined && workspace.sessionIds.includes(mainSessionId)}
        currentGroupId={currentGroupId}
        onToggle={toggleExpanded}
        onNewSession={(workspaceId) => { startSession(workspaceId, { clearPreviousDraft: false }); expandSidebar() }}
        onOpenSession={(sessionId) => { openSession(sessionId); expandSidebar() }}
        onArchive={archiveOne}
        onUnarchive={unarchiveOne}
        menu={menu?.kind === 'workspace' && menu.id === workspace.workspaceId ? menu : null}
        setMenu={setMenu}
        editing={isEditing ? editing : null}
        onEditStart={(value) => setEditing({ kind: 'workspace', id: workspace.workspaceId, value })}
        onEditChange={(value) => setEditing(current => ({ ...current, value }))}
        onEditCommit={finishEditing}
        onEditCancel={cancelEditing}
        groups={groups}
        onAssign={assign}
        onDelete={(workspaceId) => setConfirm({ kind: 'workspace', id: workspaceId })}
      />
    )
  }

  const confirmGroup = confirm?.kind === 'group' ? groups.find(group => group.id === confirm.id) : undefined
  const confirmWorkspace = confirm?.kind === 'workspace'
    ? workspaces.find(item => item.workspaceId === confirm.id)
    : undefined

  const ungroupedOpen = expanded[UNGROUPED] !== false

  return (
    <div className="wg-root">
      <style>{CSS}</style>
      <div className="wg-header">
        <span className="wg-caption">Группы</span>
        <button
          type="button"
          className="wg-icon"
          title="Новая группа"
          aria-label="Новая группа"
          disabled={store.status === 'loading'}
          onClick={startCreateGroup}
        >
          <Folder />
        </button>
        <button
          ref={addRef}
          type="button"
          className="wg-icon"
          title="Добавить рабочее пространство"
          aria-label="Добавить рабочее пространство"
          onClick={() => setPickerOpen(true)}
        >
          <Plus />
        </button>
        <button
          type="button"
          className="wg-icon"
          data-wg-filter=""
          title={`Архив: ${ARCHIVE_FILTERS.find(entry => entry.value === archiveFilter)?.label ?? ''}`}
          aria-label="Показ архива"
          aria-haspopup="menu"
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen(value => !value)}
        >
          <TrayIcon />
        </button>
      </div>
      {filterOpen && (
        <div className="wg-panel" role="menu" style={{ margin: '0 6px 6px' }}>
          {ARCHIVE_FILTERS.map(entry => (
            <button
              key={entry.value}
              type="button"
              role="menuitem"
              className={`wg-item${archiveFilter === entry.value ? ' wg-current' : ''}`}
              onClick={() => changeArchiveFilter(entry.value)}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
      <div className="wg-list" ref={sectionScroller?.bindScrollerRef}>
        {store.error !== null && store.status !== 'failed' && (
          <div className="wg-alert" role="alert">
            <span>{store.error}</span>
            <button
              type="button"
              title="Закрыть"
              aria-label="Закрыть"
              onClick={() => publish({ error: null })}
            >
              ×
            </button>
          </div>
        )}
        {store.status === 'failed' && (
          <div className="wg-empty">
            <span>Группы не загрузились.</span>
            <button type="button" className="wg-link" onClick={() => { void loadGroups(true) }}>
              Повторить
            </button>
          </div>
        )}
        {loadingGroups && <div className="wg-hint">Загружаю группы…</div>}
        {groups.map((group) => {
          const members = group.workspaceIds
            .map(id => workspaces.find(item => item.workspaceId === id))
            .filter(item => item !== undefined && assigned.get(item.workspaceId) === group.id)
          const menuOpen = menu?.kind === 'group' && menu.id === group.id
          const isEditing = editing?.kind === 'group' && editing.id === group.id
          return (
            <div key={group.id}>
              <div
                className={`wg-row wg-group${menuOpen ? ' wg-menu-open' : ''}`}
                role="button"
                tabIndex={0}
                aria-expanded={group.collapsed !== true}
                onClick={() => setGroupCollapsed(group.id, group.collapsed !== true)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setGroupCollapsed(group.id, group.collapsed !== true)
                  }
                }}
              >
                <Chevron open={group.collapsed !== true} />
                <span className="wg-glyph"><Folder /></span>
                {isEditing ? (
                  <RenameField
                    value={editing.value}
                    onChange={(value) => setEditing(current => ({ ...current, value }))}
                    onCommit={finishEditing}
                    onCancel={cancelEditing}
                  />
                ) : (
                  <span className="wg-label">{group.title}</span>
                )}
                <span className="wg-count">{members.length}</span>
                <span className="wg-actions">
                  <button
                    type="button"
                    className="wg-icon"
                    title="Действия"
                    aria-label="Действия группы"
                    data-wg-trigger=""
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={(event) => {
                      event.stopPropagation()
                      setMenu(menuOpen ? null : { kind: 'group', id: group.id, sub: null })
                    }}
                  >
                    <Dots />
                  </button>
                </span>
              </div>
              {menuOpen && (
                <div className="wg-panel" role="menu">
                  <button
                    type="button"
                    className="wg-item"
                    role="menuitem"
                    onClick={() => { setEditing({ kind: 'group', id: group.id, value: group.title }); setMenu(null) }}
                  >
                    Переименовать
                  </button>
                  <div className="wg-sep" />
                  <button
                    type="button"
                    className="wg-item wg-danger"
                    role="menuitem"
                    onClick={() => { setMenu(null); setConfirm({ kind: 'group', id: group.id }) }}
                  >
                    Удалить группу…
                  </button>
                </div>
              )}
              {group.collapsed !== true && members.map(workspace => renderWorkspace(workspace, group.id))}
            </div>
          )
        })}
        {draft !== null && (
          <div className="wg-row wg-group">
            <Chevron open />
            <span className="wg-glyph"><Folder /></span>
            <RenameField
              value={editing?.value ?? ''}
              onChange={(value) => setEditing(current => ({ ...current, value }))}
              onCommit={finishEditing}
              onCancel={cancelEditing}
            />
            <span className="wg-count">0</span>
          </div>
        )}
        {groups.length > 0 && ungrouped.length > 0 && (
          <div
            className="wg-row wg-group"
            role="button"
            tabIndex={0}
            aria-expanded={ungroupedOpen}
            onClick={() => setExpanded(current => ({ ...current, [UNGROUPED]: current[UNGROUPED] === false }))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                setExpanded(current => ({ ...current, [UNGROUPED]: current[UNGROUPED] === false }))
              }
            }}
          >
            <Chevron open={ungroupedOpen} />
            <span className="wg-glyph"><Folder /></span>
            <span className="wg-label">Без группы</span>
            <span className="wg-count">{ungrouped.length}</span>
          </div>
        )}
        {(groups.length === 0 || ungroupedOpen) && ungrouped.map(workspace => renderWorkspace(workspace, null))}
        {workspaces.length === 0 && store.status === 'ready' && (
          <div className="wg-empty">
            <span>Рабочих пространств пока нет.</span>
            <button type="button" className="wg-link" onClick={() => setPickerOpen(true)}>
              Добавить рабочее пространство
            </button>
          </div>
        )}
        {archivedSet.size > 0 && (
          <div
            className="wg-row wg-group"
            role="button"
            tabIndex={0}
            title={archiveFilter === 'only' ? 'Показать обычные чаты' : 'Показать только архивные чаты'}
            onClick={() => changeArchiveFilter(archiveFilter === 'only' ? 'hide' : 'only')}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                changeArchiveFilter(archiveFilter === 'only' ? 'hide' : 'only')
              }
            }}
          >
            <span className="wg-glyph"><TrayIcon /></span>
            <span className="wg-label">Архив</span>
            <span className="wg-count">{archivedSet.size}</span>
          </div>
        )}
        {groups.length === 0 && draft === null && workspaces.length > 0 && (
          <div className="wg-hint">
            Папка в шапке создаёт группу. Затем «…» у рабочего пространства → «Переместить в группу…».
          </div>
        )}
        {confirmWorkspace !== undefined && (
          <div className="wg-panel" role="dialog" aria-label="Убрать рабочее пространство">
            <div className="wg-question">
              Убрать «{workspaceTitle(confirmWorkspace)}» из списка? Папка и история чатов останутся на диске.
            </div>
            <button type="button" className="wg-item wg-danger" onClick={() => removeWorkspace(confirmWorkspace.workspaceId)}>
              Убрать из списка
            </button>
            <button type="button" className="wg-item" onClick={() => setConfirm(null)}>Отмена</button>
          </div>
        )}
        {archiveConfirm !== null && (
          <div className="wg-panel" role="dialog" aria-label="Остановить и архивировать">
            <div className="wg-question">
              В сессии ещё идёт работа: {activityText(archiveConfirm.activity)}. Остановить её и отправить
              сессию в архив?
            </div>
            <button
              type="button"
              className="wg-item wg-danger"
              onClick={() => stopAndArchiveOne(archiveConfirm.sessionId)}
            >
              Остановить и в архив
            </button>
            <button type="button" className="wg-item" onClick={() => setArchiveConfirm(null)}>Отмена</button>
          </div>
        )}
        {confirmGroup !== undefined && (
          <div className="wg-panel" role="dialog" aria-label="Удалить группу">
            <div className="wg-question">
              Удалить группу «{confirmGroup.title}»? Её рабочие пространства перейдут в «Без группы».
            </div>
            <button type="button" className="wg-item wg-danger" onClick={() => deleteGroup(confirmGroup.id)}>
              Удалить группу
            </button>
            <button type="button" className="wg-item" onClick={() => setConfirm(null)}>Отмена</button>
          </div>
        )}
      </div>
      {typeof renderFactorySlot === 'function' && renderFactorySlot('workspace.picker', {
        open: pickerOpen,
        anchorRef: addRef,
        selectedId: undefined,
        onPick: (workspaceId) => {
          setPickerOpen(false)
          expandSidebar()
          // The shipped header opens the picked (or newly created) workspace.
          startSession(workspaceId, { clearPreviousDraft: false })
        },
        onClose: () => setPickerOpen(false),
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ *
 * Registration
 * ------------------------------------------------------------------ */

/**
 * Keep one broken row from taking the whole sidebar down: a render failure in
 * the grouped list falls back to a short notice instead of an empty region.
 */
class GroupsBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    console.error('[dsh-workspace-groups] grouped browser failed:', error)
  }

  render() {
    if (this.state.error !== null) {
      return (
        <div className="wg-root">
          <style>{CSS}</style>
          <div className="wg-alert" role="alert">
            <span>Группы не загрузились: {messageOf(this.state.error)}</span>
            <button type="button" onClick={() => window.location.reload()}>Перезагрузить</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

/** The registered component: the grouped browser behind one boundary. */
function WorkspaceGroupsEntry(props) {
  return (
    <GroupsBoundary>
      <WorkspaceGroups {...props} />
    </GroupsBoundary>
  )
}

/**
 * Register the grouped browser over the sidebar's workspace region.
 * @param ctx - Client root context.
 */
export function apply(ctx) {
  const workspaces = ctx.get('workspaces')
  const uiWorkspace = ctx.get('uiWorkspace')

  const injected = () => ({
    openSession: (sessionId) => uiWorkspace.openSession(sessionId),
    startSession: (workspaceId, options) => uiWorkspace.startSession(workspaceId, options),
    renameWorkspace: (workspaceId, title) => workspaces.rename(workspaceId, title),
    deleteWorkspace: (workspaceId) => workspaces.delete(workspaceId),
    archiveSession: (sessionId, options) => uiWorkspace.archiveSession(sessionId, options),
    unarchiveSession: (sessionId) => uiWorkspace.unarchiveSession(sessionId),
  })

  // Store state belongs to this plugin's lifetime, not to the module forever.
  ctx.effect(() => () => resetStore(), 'workspace-groups: group store lifetime')

  ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register(
    {
      name: 'sidebar.workspaces',
      // A lower priority shadows ui-workspace's browser: the lowest renders.
      priority: -10,
      inject: injected,
    },
    WorkspaceGroupsEntry,
  ))
}

export { GroupsBoundary, WorkspaceGroups }
