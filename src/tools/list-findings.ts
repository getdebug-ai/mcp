import { z } from "zod";
import type { GetdebugAuth } from "../auth.js";
import { apiFetch } from "../api.js";

export const ListFindingsInput = z.object({
  projectId: z.string().min(1).describe("Project id (from list_projects)."),
  severity: z
    .enum(["critical", "high", "medium", "low", "info"])
    .optional()
    .describe("Filter to a single severity. Omit for all severities."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(25)
    .describe("Max number of findings to return (1-100)."),
});
export type ListFindingsArgs = z.infer<typeof ListFindingsInput>;

interface FindingRow {
  id: string;
  title: string;
  severity: string;
  category: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  cwe?: string;
  owasp?: string;
  hasFix?: boolean;
  suppressed?: boolean;
}

interface ListFindingsResponse {
  findings: FindingRow[];
  total?: number;
}

export async function listFindings(
  auth: GetdebugAuth,
  args: ListFindingsArgs,
): Promise<string> {
  const params = new URLSearchParams({
    projectId: args.projectId,
    limit: String(args.limit),
  });
  if (args.severity) params.set("severity", args.severity);

  const res = await apiFetch<ListFindingsResponse>(
    auth,
    `/v1/findings?${params.toString()}`,
  );
  if (!res.ok) {
    return `Error (${res.error.code}): ${res.error.message}`;
  }
  const rows = res.data.findings;
  if (rows.length === 0) {
    return `No findings for project ${args.projectId}${args.severity ? ` at severity ${args.severity}` : ""}.`;
  }

  const header = `Showing ${rows.length}${typeof res.data.total === "number" ? ` of ${res.data.total}` : ""} findings for project ${args.projectId}.`;
  const lines = rows.map((f) => {
    const refs = [f.cwe, f.owasp].filter(Boolean).join(" · ");
    const tail = [
      f.hasFix ? "fix available" : null,
      f.suppressed ? "suppressed" : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return [
      `- [${f.severity.toUpperCase()}] ${f.title}`,
      `  id=${f.id} · ${f.filePath}:${f.lineStart}${f.lineEnd !== f.lineStart ? `-${f.lineEnd}` : ""}`,
      refs ? `  ${refs}` : null,
      tail ? `  ${tail}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  });
  return [header, "", ...lines].join("\n");
}
