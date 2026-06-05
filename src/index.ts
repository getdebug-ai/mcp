#!/usr/bin/env node
// getdebug MCP server. Exposes a small set of tools so Claude, Cursor,
// or any MCP-compatible client can read getdebug projects, findings,
// and fix proposals over the authenticated bearer token stored at
// ~/.getdebug/config.json by `getdebug login`.
//
// Transport: stdio. The host process spawns this binary and talks JSON-RPC
// over the child's stdin/stdout. Logs go to stderr only — anything written
// to stdout that isn't a valid MCP message corrupts the protocol.

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { zodToJsonSchema } from "zod-to-json-schema";

import { AuthError, loadAuth } from "./auth.js";
import { listProjects } from "./tools/list-projects.js";
import { ListFindingsInput, listFindings } from "./tools/list-findings.js";
import { GetFindingInput, getFinding } from "./tools/get-finding.js";
import { ListFixesInput, listFixes } from "./tools/list-fixes.js";
import { StartScanInput, startScan } from "./tools/start-scan.js";
import { GetTrialLimitsInput, getTrialLimits } from "./tools/get-trial-limits.js";
import { ListSuppressionsInput, listSuppressions } from "./tools/list-suppressions.js";
import { GetPostureInput, getPosture } from "./tools/get-posture.js";

const SERVER_NAME = "getdebug";
const SERVER_VERSION = "0.4.0";

const server = new Server(
  { name: SERVER_NAME, version: SERVER_VERSION },
  { capabilities: { tools: {} } },
);

const tools = [
  {
    name: "list_projects",
    description:
      "List the projects connected to the user's active getdebug org. Returns project ids, names, last-run status, and finding counts.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_findings",
    description:
      "List security findings for a given project. Supports severity + limit filters. Returns id, severity, category, file path + line, and whether a fix is available.",
    inputSchema: zodToJsonSchema(ListFindingsInput),
  },
  {
    name: "get_finding",
    description:
      "Fetch the full details of a single finding by id, including explanation, code snippet, CWE/OWASP refs, and the proposed-fix diff if one exists.",
    inputSchema: zodToJsonSchema(GetFindingInput),
  },
  {
    name: "list_fixes",
    description:
      "List proposed/applied fixes, optionally scoped to a project or filtered by status. Each fix links back to its finding and the open pull request URL (if one was created).",
    inputSchema: zodToJsonSchema(ListFixesInput),
  },
  {
    name: "start_scan",
    description:
      "Enqueue a fresh hosted analyze run on the given project. Returns the run id; new findings appear within ~1-2 minutes (re-call list_findings to fetch them).",
    inputSchema: zodToJsonSchema(StartScanInput),
  },
  {
    name: "get_trial_limits",
    description:
      "Return the org's trial daily-cap usage (repos scanned today / cap, runs across all repos today, reset time). Use BEFORE start_scan to confirm a scan will be allowed — free/trial orgs are capped at 2 repos + 3 reruns per repo per UTC day. Returns 'enforcement: null' for paid plans + BYO-key orgs where caps don't apply.",
    inputSchema: zodToJsonSchema(GetTrialLimitsInput),
  },
  {
    name: "list_suppressions",
    description:
      "List the org's active suppressions — findings the team has marked as accepted / won't fix / false positive. Each row shows the scope (project or org-wide), the target (finding hash / pattern id / category), the reason supplied, and who suppressed it. Useful when triaging new findings against existing team policy.",
    inputSchema: zodToJsonSchema(ListSuppressionsInput),
  },
  {
    name: "get_posture",
    description:
      "Return the org's security posture snapshot: total open findings by severity, MTTR per severity, lifecycle stats (re-introductions, this-week-vs-last-week, open-over-30-days), and (when present) the suppression-loop signal showing findings the model now drops at write-time because the team marked them accepted before.",
    inputSchema: zodToJsonSchema(GetPostureInput),
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  try {
    const auth = loadAuth();
    const name = req.params.name;
    const args = req.params.arguments ?? {};

    if (name === "list_projects") {
      const text = await listProjects(auth);
      return { content: [{ type: "text", text }] };
    }
    if (name === "list_findings") {
      const parsed = ListFindingsInput.parse(args);
      const text = await listFindings(auth, parsed);
      return { content: [{ type: "text", text }] };
    }
    if (name === "get_finding") {
      const parsed = GetFindingInput.parse(args);
      const text = await getFinding(auth, parsed);
      return { content: [{ type: "text", text }] };
    }
    if (name === "list_fixes") {
      const parsed = ListFixesInput.parse(args);
      const text = await listFixes(auth, parsed);
      return { content: [{ type: "text", text }] };
    }
    if (name === "start_scan") {
      const parsed = StartScanInput.parse(args);
      const text = await startScan(auth, parsed);
      return { content: [{ type: "text", text }] };
    }
    if (name === "get_trial_limits") {
      const parsed = GetTrialLimitsInput.parse(args);
      const text = await getTrialLimits(auth, parsed);
      return { content: [{ type: "text", text }] };
    }
    if (name === "list_suppressions") {
      const parsed = ListSuppressionsInput.parse(args);
      const text = await listSuppressions(auth, parsed);
      return { content: [{ type: "text", text }] };
    }
    if (name === "get_posture") {
      const parsed = GetPostureInput.parse(args);
      const text = await getPosture(auth, parsed);
      return { content: [{ type: "text", text }] };
    }
    return {
      content: [{ type: "text", text: `Unknown tool: ${name}` }],
      isError: true,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return {
        content: [{ type: "text", text: err.message }],
        isError: true,
      };
    }
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: "text", text: `Error: ${message}` }],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
// Stderr-only log; stdout is reserved for protocol messages.
process.stderr.write(`${SERVER_NAME} mcp server v${SERVER_VERSION} ready\n`);
