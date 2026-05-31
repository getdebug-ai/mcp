import type { GetdebugAuth } from "./auth.js";

export interface ApiOk<T> {
  ok: true;
  data: T;
}
export interface ApiErr {
  ok: false;
  error: { code: string; message: string };
}
export type ApiResult<T> = ApiOk<T> | ApiErr;

// Thin fetch wrapper. Matches the api's `{ok,data} | {ok:false,error}`
// envelope (see CLAUDE.md "Errors are values"). The MCP tools surface
// the error message back to the agent verbatim so the user sees the
// real failure mode (not-signed-in, 404, etc) instead of a generic
// "tool failed" string.
export async function apiFetch<T>(
  auth: GetdebugAuth,
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  const url = `${auth.apiBase}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${auth.token}`,
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch (err) {
    return {
      ok: false,
      error: {
        code: "network_error",
        message: err instanceof Error ? err.message : String(err),
      },
    };
  }

  if (res.status === 401) {
    return {
      ok: false,
      error: {
        code: "unauthorized",
        message: "Token rejected. Run `getdebug login` again to mint a fresh one.",
      },
    };
  }

  const text = await res.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    return {
      ok: false,
      error: {
        code: "malformed_response",
        message: `${res.status} ${res.statusText}: non-JSON response`,
      },
    };
  }

  if (
    parsed &&
    typeof parsed === "object" &&
    "ok" in parsed &&
    typeof (parsed as { ok: unknown }).ok === "boolean"
  ) {
    return parsed as ApiResult<T>;
  }

  return {
    ok: false,
    error: {
      code: "unexpected_shape",
      message: `${res.status}: response did not match {ok,data}|{ok,error} envelope`,
    },
  };
}
