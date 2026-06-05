import { z } from "zod";
import type { GetdebugAuth } from "../auth.js";
import { apiFetch } from "../api.js";

export const ListSuppressionsInput = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(200)
    .default(50)
    .describe("Max number of suppressions to return (1-200)."),
});
export type ListSuppressionsArgs = z.infer<typeof ListSuppressionsInput>;

interface SuppressionRow {
  id: string;
  projectId: string | null;
  projectName: string | null;
  contentHash: string | null;
  patternId: string | null;
  category: string | null;
  reason: string;
  createdAt: string;
  expiresAt: string | null;
  suppressedByEmail: string | null;
  suppressedByName: string | null;
}

interface ListSuppressionsResponse {
  suppressions: SuppressionRow[];
}

export async function listSuppressions(
  auth: GetdebugAuth,
  args: ListSuppressionsArgs,
): Promise<string> {
  const res = await apiFetch<ListSuppressionsResponse>(
    auth,
    "/v1/orgs/me/suppressions",
  );
  if (!res.ok) return `Error (${res.error.code}): ${res.error.message}`;

  const rows = res.data.suppressions.slice(0, args.limit);
  if (rows.length === 0) {
    return "No active suppressions for this org.";
  }

  const header = `Showing ${rows.length} active suppression${rows.length === 1 ? "" : "s"}:`;
  const lines = rows.map((s) => {
    const scope = s.projectName
      ? `project: ${s.projectName}`
      : "org-wide";
    const target = s.contentHash
      ? `finding-hash: ${s.contentHash.slice(0, 12)}…`
      : s.patternId
        ? `pattern: ${s.patternId}`
        : s.category
          ? `category: ${s.category}`
          : "(scope: unknown)";
    const actor = s.suppressedByName ?? s.suppressedByEmail ?? "(system)";
    return [
      `- ${target} (${scope})`,
      `  reason: ${s.reason}`,
      `  by: ${actor} on ${s.createdAt}`,
    ].join("\n");
  });
  return [header, "", ...lines].join("\n");
}
