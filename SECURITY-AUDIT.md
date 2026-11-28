# Security audit — dsh-workspace-groups

**Version audited:** 0.1.0 · **Date:** 2026-11-28 · **Reviewed by:** the read-only
`security-audit` agent preset in DeepSeek Harness.

**Method:** static review of this repository's Host and Client code, manifest, patch and
packaging, followed by the plugin's own smoke tests after every fix. No code was executed
during the audit itself; nothing outside this repository was reviewed: DSH itself,
`node_modules`, and third-party services are out of scope.

## Data flow

Nothing leaves the machine. The browser half calls `GET/PUT /api/workspace-groups` on the same
origin; the Host half reads and writes `$DSH_HOME/workspace-groups.json`. The stored payload is
group ids/titles and workspace ids — no paths, no chat content.


## Findings and fixes

| id | severity | problem | fix |
|---|---|---|---|
| WG-1 | low | The route compared `Origin.host` with the caller-supplied `Host` and never pinned `Host` to the real authority, so a DNS-rebinding page could read and rewrite the grouping. | Full trust fence: loopback peer when a socket is present, `Host` naming this very port on a loopback name, no cross-site fetch context, same-origin `Origin` on writes. |
| WG-2 | low | The atomic write used a predictable temp name (`.tmp-<pid>`), which a planted symlink could redirect. | Unique temp file in the same directory, mode `0600`, exclusive create, then rename. |
| — | low | An oversized body was `resume()`d instead of dropped, and there was no read timeout. | The request is destroyed on overflow and has a 10 s body deadline. |

## Verified guarantees

- The state path is fixed; group ids and titles are data and never become paths.
- No `innerHTML`, `dangerouslySetInnerHTML` or `eval`; titles render as text.
- Writes are atomic and a corrupt file is copied aside before the empty state takes over.
- The body is capped at 256 KiB before parsing, and only loopback sockets are accepted.
- No child processes, no network client, no environment secrets: imports are `node:fs`, `node:os`, `node:path`.

## Residual risk

The state file lives in the DSH home and is not encrypted; it contains project names and
workspace ids, nothing secret.
