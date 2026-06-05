import { z } from "zod";
import type { GetdebugAuth } from "../auth.js";
import { apiFetch } from "../api.js";

export const GetTrialLimitsInput = z.object({});
export type GetTrialLimitsArgs = z.infer<typeof GetTrialLimitsInput>;

interface TrialLimitsResponse {
  // "trial" means daily caps apply; null means paid plan or BYO LLM
  // key — no caps for this org.
  enforcement: "trial" | null;
  reposUsedToday: number;
  reposCap: number;
  runsTotalToday: number;
  resetAt: string;
}

export async function getTrialLimits(
  auth: GetdebugAuth,
  _args: GetTrialLimitsArgs,
): Promise<string> {
  const res = await apiFetch<TrialLimitsResponse>(auth, "/v1/orgs/me/trial-limits");
  if (!res.ok) return `Error (${res.error.code}): ${res.error.message}`;

  const d = res.data;
  if (d.enforcement === null) {
    return [
      "**Trial limits: not enforced** for this org.",
      "",
      "The org is on a paid plan OR has a BYO LLM key configured.",
      "Daily repo + rerun caps do not apply. Scan freely.",
    ].join("\n");
  }

  const remainingRepos = Math.max(0, d.reposCap - d.reposUsedToday);
  const resetReadable = new Date(d.resetAt).toISOString();
  const status = remainingRepos === 0 ? "AT CAP" : "OK";

  return [
    `**Trial daily usage** (status: ${status})`,
    "",
    `- Repos scanned today: ${d.reposUsedToday} / ${d.reposCap}`,
    `- Runs across all repos today: ${d.runsTotalToday}`,
    `- Reset at: ${resetReadable}`,
    "",
    remainingRepos === 0
      ? "Triggering another scan on a NEW repo will return 402 until the cap resets. Re-runs on already-counted repos still go (up to 3/day/repo)."
      : `${remainingRepos} new-repo slot${remainingRepos === 1 ? "" : "s"} left today.`,
    "",
    "To remove caps: upgrade to Pro at https://getdebug.dev/settings/billing OR configure a BYO LLM key at https://getdebug.dev/settings/account.",
  ].join("\n");
}
