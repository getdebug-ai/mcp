import { z } from "zod";
import type { GetdebugAuth } from "../auth.js";
import { apiFetch } from "../api.js";

export const ListFixesInput = z.object({
  projectId: z
    .string()
    .min(1)
    .optional()
    .describe("Project id (from list_projects). Omit to list fixes across the whole org."),
  status: z
    .enum(["proposed", "applied", "rejected", "superseded", "manual"])
    .optional()
    .describe("Filter to a single fix status. Omit for all statuses."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(25)
    .describe("Max number of fixes to return (1-100)."),
});
export type ListFixesArgs = z.infer<typeof ListFixesInput>;

interface FixRow {
  id: string;
  status: string;
  createdAt: string;
  finding: {
    id: string;
    title: string;
    severity: string;
    category: string;
    filePath: string;
    lineStart: number;
  };
  project: {
    id: string;
    name: string;
  };
  pullRequest: {
    url: string;
    status: string | null;
    branch: string | null;
  } | null;
}

interface ListFixesResponse {
  fixes: FixRow[];
}

export async function listFixes(
  auth: GetdebugAuth,
  args: ListFixesArgs,
): Promise<string> {
  const params = new URLSearchParams({ limit: String(args.limit) });
  if (args.projectId) params.set("projectId", args.projectId);
  if (args.status) params.set("status", args.status);

  const res = await apiFetch<ListFixesResponse>(
    auth,
    `/v1/fixes?${params.toString()}`,
  );
  if (!res.ok) {
    return `Error (${res.error.code}): ${res.error.message}`;
  }
  const rows = res.data.fixes;
  if (rows.length === 0) {
    const scope = args.projectId ? `project ${args.projectId}` : "your org";
    return `No fixes for ${scope}${args.status ? ` with status ${args.status}` : ""}.`;
  }

  const header = `Showing ${rows.length} fix${rows.length === 1 ? "" : "es"}.`;
  const lines = rows.map((f) => {
    const pr = f.pullRequest ? `\n  PR: ${f.pullRequest.url} (${f.pullRequest.status ?? "open"})` : "";
    return [
      `- [${f.finding.severity.toUpperCase()} · ${f.status}] ${f.finding.title}`,
      `  fix=${f.id} · finding=${f.finding.id}`,
      `  ${f.project.name} · ${f.finding.filePath}:${f.finding.lineStart}${pr}`,
    ].join("\n");
  });
  return [header, "", ...lines].join("\n");
}
