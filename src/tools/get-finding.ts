import { z } from "zod";
import type { GetdebugAuth } from "../auth.js";
import { apiFetch } from "../api.js";

export const GetFindingInput = z.object({
  findingId: z.string().min(1).describe("Finding id (from list_findings)."),
});
export type GetFindingArgs = z.infer<typeof GetFindingInput>;

interface FindingDetail {
  id: string;
  title: string;
  severity: string;
  category: string;
  explanation: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  snippet?: string;
  cwe?: string;
  owasp?: string;
  detection?: string;
  confidence?: number;
  fix?: {
    id: string;
    status: string;
    diff?: string;
  } | null;
}

interface GetFindingResponse {
  finding: FindingDetail;
}

export async function getFinding(
  auth: GetdebugAuth,
  args: GetFindingArgs,
): Promise<string> {
  const res = await apiFetch<GetFindingResponse>(
    auth,
    `/v1/findings/${encodeURIComponent(args.findingId)}`,
  );
  if (!res.ok) {
    return `Error (${res.error.code}): ${res.error.message}`;
  }
  const f = res.data.finding;
  const refs = [f.cwe, f.owasp].filter(Boolean).join(" · ");
  const sections: string[] = [
    `# ${f.title}`,
    `**Severity:** ${f.severity} · **Category:** ${f.category}${refs ? ` · ${refs}` : ""}`,
    `**Location:** ${f.filePath}:${f.lineStart}${f.lineEnd !== f.lineStart ? `-${f.lineEnd}` : ""}`,
    "",
    f.explanation,
  ];
  if (f.snippet) {
    sections.push("", "```", f.snippet, "```");
  }
  if (f.fix) {
    sections.push("", `## Proposed fix (id=${f.fix.id}, status=${f.fix.status})`);
    if (f.fix.diff) {
      sections.push("```diff", f.fix.diff, "```");
    } else {
      sections.push("_(no diff inline — fetch via /v1/fixes/:id for the patch)_");
    }
  }
  if (typeof f.confidence === "number") {
    sections.push("", `_confidence: ${f.confidence.toFixed(2)}_`);
  }
  return sections.join("\n");
}
