import { z } from "zod";
import type { GetdebugAuth } from "../auth.js";
import { apiFetch } from "../api.js";

export const GetPostureInput = z.object({});
export type GetPostureArgs = z.infer<typeof GetPostureInput>;

type Severity = "critical" | "high" | "medium" | "low" | "info";

interface PostureResponse {
  totalOpen: number;
  openBySeverity: Record<Severity, number>;
  mttrDays: Record<Severity, number | null>;
  introducedThisWeek: number;
  openOver30Days: number;
  openAgeBuckets: {
    age0to7: number;
    age7to30: number;
    age30to90: number;
    age90Plus: number;
  };
  reintroducedCount: number;
  weekly: { weekStart: string; opened: number; resolved: number }[];
  weeklySuppressed?: { weekStart: string; suppressed: number }[];
  trend: { day: string; bySeverity: Record<Severity, number>; total: number }[];
}

export async function getPosture(
  auth: GetdebugAuth,
  _args: GetPostureArgs,
): Promise<string> {
  const res = await apiFetch<PostureResponse>(auth, "/v1/posture");
  if (!res.ok) return `Error (${res.error.code}): ${res.error.message}`;

  const d = res.data;
  const sev = d.openBySeverity;
  const ageOver30 = d.openAgeBuckets.age30to90 + d.openAgeBuckets.age90Plus;

  const lines: string[] = [
    `**Security posture** — ${d.totalOpen} open finding${d.totalOpen === 1 ? "" : "s"} across the org.`,
    "",
    `**By severity:** critical ${sev.critical} · high ${sev.high} · medium ${sev.medium} · low ${sev.low} · info ${sev.info}`,
    "",
    `**Lifecycle:** ${d.introducedThisWeek} introduced this week · ${d.reintroducedCount} re-introduced (open finding that had been resolved before) · ${ageOver30} open >30 days`,
    "",
    `**MTTR (days to resolve):** critical ${d.mttrDays.critical ?? "—"} · high ${d.mttrDays.high ?? "—"} · medium ${d.mttrDays.medium ?? "—"}`,
  ];

  // Last-week + this-week opened-vs-resolved comparison.
  if (d.weekly.length >= 2) {
    const thisWk = d.weekly[d.weekly.length - 1];
    const prevWk = d.weekly[d.weekly.length - 2];
    if (thisWk && prevWk) {
      const delta = thisWk.opened - thisWk.resolved;
      lines.push(
        "",
        `**This week:** ${thisWk.opened} opened · ${thisWk.resolved} resolved · net ${delta >= 0 ? "+" : ""}${delta}`,
        `**Last week:** ${prevWk.opened} opened · ${prevWk.resolved} resolved`,
      );
    }
  }

  // Suppression-loop signal — Phase 1.7 Item 4.
  if (d.weeklySuppressed && d.weeklySuppressed.length > 0) {
    const totalSuppressed = d.weeklySuppressed.reduce((a, w) => a + w.suppressed, 0);
    lines.push(
      "",
      `**Suppression loop:** ${totalSuppressed} finding${totalSuppressed === 1 ? "" : "s"} dropped at write-time over the last 8 weeks (the model learning the team's accepted patterns).`,
    );
  }

  return lines.join("\n");
}
