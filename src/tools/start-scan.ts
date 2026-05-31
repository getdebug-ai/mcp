import { z } from "zod";
import type { GetdebugAuth } from "../auth.js";
import { apiFetch } from "../api.js";

export const StartScanInput = z.object({
  projectId: z
    .string()
    .min(1)
    .describe("Project id (from list_projects). Use the id, not the project name."),
});
export type StartScanArgs = z.infer<typeof StartScanInput>;

interface StartScanResponse {
  id: string;
  status: string;
}

// Enqueues an analyze run on the hosted worker. Returns the run id; the
// caller (or the user via the dashboard) can poll the run for progress.
// MCP-side this is intentionally fire-and-forget: streaming progress over
// a stdio transport adds complexity and most clients don't render it.
// The agent can re-call list_findings after a minute or so to see the
// new results.
export async function startScan(
  auth: GetdebugAuth,
  args: StartScanArgs,
): Promise<string> {
  const res = await apiFetch<StartScanResponse>(
    auth,
    `/v1/projects/${encodeURIComponent(args.projectId)}/runs`,
    { method: "POST", body: "{}" },
  );
  if (!res.ok) {
    return `Error (${res.error.code}): ${res.error.message}`;
  }
  return [
    `Run ${res.data.id} enqueued (status: ${res.data.status}).`,
    "",
    "The worker is now cloning, parsing, and analyzing the repo.",
    "Findings typically appear within 1-2 minutes. Re-call list_findings",
    `(projectId="${args.projectId}") to fetch the new results, or watch`,
    `the dashboard at https://www.getdebug.dev/projects/${args.projectId}.`,
  ].join("\n");
}
