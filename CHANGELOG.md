# Changelog

## 0.2.0 — 2026-05-31

First public release of the getdebug MCP server. Available as
`@getdebug/mcp` on npm; source lives at
[github.com/getdebug-ai/mcp](https://github.com/getdebug-ai/mcp).

### Added

Five read-side tools exposed over MCP stdio, all backed by the same
bearer token `getdebug login` already creates at `~/.getdebug/config.json`
— no separate auth, no MCP-specific token to manage.

- **`list_projects`** — projects in the active org, with last-run status
  + finding counts.
- **`list_findings`** — findings for a project, filterable by severity,
  with id / file / line / CWE / OWASP.
- **`get_finding`** — full details of one finding: explanation, snippet,
  CWE/OWASP refs, and the proposed-fix diff when one exists.
- **`list_fixes`** — proposed/applied fixes (optionally scoped to a
  project or status), with finding link + PR URL.
- **`start_scan`** — enqueue a fresh hosted analyze run on a project.
  Findings appear in ~1-2 min; re-call `list_findings` to fetch.

### Security

- The server refuses to load `~/.getdebug/config.json` unless it's
  `chmod 600` — matches the CLI's read-time permission check, so an MCP
  client can never re-broaden the perms the CLI enforces.
- All API calls go to `https://api.getdebug.dev` over HTTPS (the same
  endpoint and trust model the CLI uses). The transport between the MCP
  client and this process is stdio inside the host's own sandbox.
- Logs go to stderr only — anything to stdout that isn't a valid MCP
  message would corrupt the protocol.

### Known limitations

- Write-side tools (`apply_fix`, `suppress_finding`) are intentionally
  not exposed in 0.2.0. When `get_finding` shows a proposed-fix diff,
  applying it still happens via the PR review flow on the dashboard.
  Coming in a future release once the write-path UX is locked in.
