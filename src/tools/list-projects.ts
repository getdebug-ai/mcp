import { z } from "zod";
import type { GetdebugAuth } from "../auth.js";
import { apiFetch } from "../api.js";

export const listProjectsInputSchema = {} as const;
export const ListProjectsInput = z.object({});

interface ProjectRow {
  id: string;
  name: string;
  source?: string;
  lastRunAt?: string | null;
  lastRunStatus?: string | null;
  findingsCount?: number;
}

interface ListProjectsResponse {
  projects: ProjectRow[];
}

export async function listProjects(auth: GetdebugAuth): Promise<string> {
  const res = await apiFetch<ListProjectsResponse>(auth, "/v1/projects");
  if (!res.ok) {
    return `Error (${res.error.code}): ${res.error.message}`;
  }
  if (res.data.projects.length === 0) {
    return "No projects connected yet. Visit https://www.getdebug.dev/projects/new to connect a repo.";
  }
  const lines = res.data.projects.map((p) => {
    const status = p.lastRunStatus ? ` · last run: ${p.lastRunStatus}` : "";
    const findings =
      typeof p.findingsCount === "number" ? ` · ${p.findingsCount} findings` : "";
    return `- ${p.name} (id=${p.id})${status}${findings}`;
  });
  return lines.join("\n");
}
