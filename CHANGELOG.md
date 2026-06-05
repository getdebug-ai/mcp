# Changelog

## 0.4.0 — 2026-06-05

Three new tools that surface org-level state agents need before they
trigger work — the cap signal, the team's accepted-pattern policy,
and the security posture snapshot. Version-skips 0.3.0 to align with
the CLI release cadence; nothing else changed under 0.3.

### Added
- **`get_trial_limits`** — returns the org's trial daily-cap usage
  (repos scanned today vs cap, runs across all repos today, UTC
  reset time). Returns `enforcement: null` for paid plans and orgs
  with BYO LLM credentials — caps don't apply to either. Useful as
  a pre-flight check before `start_scan` so the agent knows whether
  the next scan will be allowed or returns 402.
- **`list_suppressions`** — returns the org's active suppressions
  (findings the team has marked as accepted / won't fix / false
  positive). Each row shows the scope (project or org-wide), the
  target (finding hash / pattern id / category), the reason
  supplied, and who suppressed it. Useful for triage agents that
  need to respect existing team policy before re-raising a finding.
- **`get_posture`** — returns the org's security posture snapshot:
  open findings by severity, MTTR per severity, lifecycle stats
  (re-introductions, this-week-vs-last-week deltas, open-over-30-
  days), and (when present) the suppression-loop signal from CLI
  0.3.0's Phase 1.7 Item 4 work.

### Notes
- Eight tools total now (`list_projects`, `list_findings`,
  `get_finding`, `list_fixes`, `start_scan`, `get_trial_limits`,
  `list_suppressions`, `get_posture`).
- All read-only except `start_scan`. Same bearer-token auth flow as
  every prior version: `~/.getdebug/config.json` from
  `getdebug login`.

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
