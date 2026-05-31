import { readFileSync, statSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";

const CONFIG_RELATIVE = ".getdebug/config.json";
const DEFAULT_API_BASE = "https://api.getdebug.dev";

export interface GetdebugAuth {
  apiBase: string;
  token: string;
  userEmail?: string;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "no_config"
      | "insecure_perms"
      | "malformed_config"
      | "no_token",
  ) {
    super(message);
    this.name = "AuthError";
  }
}

// Read ~/.getdebug/config.json. Mirrors cli/internal/config/config.go:
//   - Token + apiBaseUrl + userEmail JSON shape
//   - On Unix, refuses to load if the file isn't 0600 (matches Go's
//     ErrInsecurePerms — the token is a long-lived bearer credential)
//   - Returns an AuthError the caller can surface verbatim to the user
export function loadAuth(): GetdebugAuth {
  const path = join(homedir(), CONFIG_RELATIVE);

  let raw: string;
  try {
    if (platform() !== "win32") {
      const st = statSync(path);
      const mode = st.mode & 0o777;
      if ((mode & 0o077) !== 0) {
        throw new AuthError(
          `~/.getdebug/config.json has insecure permissions (${mode.toString(8)}). Run \`chmod 600 ~/.getdebug/config.json\` and retry.`,
          "insecure_perms",
        );
      }
    }
    raw = readFileSync(path, "utf8");
  } catch (err) {
    if (err instanceof AuthError) throw err;
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      throw new AuthError(
        "Not signed in. Run `getdebug login` first — see https://www.getdebug.dev/docs.",
        "no_config",
      );
    }
    throw err;
  }

  let parsed: { token?: unknown; apiBaseUrl?: unknown; userEmail?: unknown };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AuthError(
      "~/.getdebug/config.json is not valid JSON. Delete it and run `getdebug login` again.",
      "malformed_config",
    );
  }

  const token = typeof parsed.token === "string" ? parsed.token : "";
  if (!token) {
    throw new AuthError(
      "~/.getdebug/config.json has no token. Run `getdebug login` again.",
      "no_token",
    );
  }

  const apiBase =
    typeof parsed.apiBaseUrl === "string" && parsed.apiBaseUrl
      ? parsed.apiBaseUrl
      : (process.env.GETDEBUG_API_URL ?? DEFAULT_API_BASE);

  return {
    apiBase: apiBase.replace(/\/+$/, ""),
    token,
    userEmail: typeof parsed.userEmail === "string" ? parsed.userEmail : undefined,
  };
}
