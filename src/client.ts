import { getAuthHeaders } from "./auth.js";
import { currentContext } from "./context.js";

const DEFAULT_BASE_URL = "https://api.walletap.io";

/**
 * Resolved per call, not captured at module load. A hosted, multi-tenant server
 * has to be able to vary this per request, and a module-level const is frozen
 * at the first import for the life of the warm instance.
 */
function baseUrl(): string {
  return (
    currentContext()?.baseUrl ??
    process.env.WALLETAP_API_BASE_URL ??
    DEFAULT_BASE_URL
  );
}

export interface WalletapResponse<T = unknown> {
  ok: true;
  data: T;
}

export interface WalletapError {
  ok: false;
  error: string;
}

export type WalletapResult<T = unknown> = WalletapResponse<T> | WalletapError;

export async function walletapFetch<T = unknown>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    params?: Record<string, string | number | boolean | undefined>;
  } = {}
): Promise<WalletapResult<T>> {
  const { method = "GET", body, params } = options;

  const base = baseUrl();
  let url = `${base}${path}`;
  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        searchParams.set(key, String(value));
      }
    }
    const qs = searchParams.toString();
    if (qs) url += `?${qs}`;
  }

  let authHeaders: Record<string, string>;
  try {
    authHeaders = getAuthHeaders();
  } catch (e) {
    return {
      ok: false,
      error: (e as Error).message,
    };
  }

  const headers: Record<string, string> = {
    ...authHeaders,
    "Content-Type": "application/json",
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    return {
      ok: false,
      error: `Could not reach Walletap API (${base}). Check connectivity. Details: ${(e as Error).message}`,
    };
  }

  if (!response.ok) {
    return { ok: false, error: await formatHttpError(response, path) };
  }

  // Handle CSV responses
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/csv")) {
    const text = await response.text();
    return { ok: true, data: text as unknown as T };
  }

  // Handle empty responses
  const text = await response.text();
  if (!text) {
    return { ok: true, data: {} as T };
  }

  try {
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: true, data: text as unknown as T };
  }
}

async function formatHttpError(
  response: Response,
  path: string
): Promise<string> {
  const status = response.status;

  switch (status) {
    case 401:
      return "Authentication failed. Verify your credentials in .env";
    case 403:
      return "Permission denied. This action requires a higher API tier or scope.";
    case 404:
      return `Resource not found: ${path}. Use a list tool to find valid IDs.`;
    case 429: {
      const retryAfter = response.headers.get("Retry-After") ?? "60";
      return `Rate limit reached. Retry after ${retryAfter}s.`;
    }
    case 422: {
      try {
        const body = await response.json();
        if (body && typeof body === "object" && "errors" in body) {
          const errors = body.errors as Record<string, string>;
          const fields = Object.entries(errors)
            .map(([field, msg]) => `  ${field}: ${msg}`)
            .join("\n");
          return `Validation failed:\n${fields}`;
        }
        if (body && typeof body === "object" && "error" in body) {
          return `Validation failed: ${(body as { error: string }).error}`;
        }
        return `Validation failed: ${JSON.stringify(body)}`;
      } catch {
        return "Validation failed (422). Check your input fields.";
      }
    }
    default:
      // The body usually carries the actionable part — e.g. /api/files answers
      // 400 with `{"error":"Source returned 404 for <url>. The URL does not
      // exist ... supply a different URL"}` when the URL the caller gave is
      // dead. Surfacing that lets the model self-correct instead of retrying a
      // URL that will never resolve, or concluding that we're down.
      try {
        const body = await response.text();
        const trimmed = body.trim();
        if (trimmed) {
          // Pull out `error` / `message` from JSON if present, otherwise use
          // the raw body text.
          try {
            const parsed = JSON.parse(trimmed);
            const msg =
              (parsed && typeof parsed === "object" && (parsed.error || parsed.message)) ||
              null;
            if (msg) return `HTTP ${status}: ${String(msg).slice(0, 300)}`;
          } catch {
            // not JSON; fall through to raw text
          }
          return `HTTP ${status}: ${trimmed.slice(0, 300)}`;
        }
      } catch {
        // body read failed; fall through
      }
      if (status >= 500) {
        return `Walletap API error (${status}). Try again or check status.walletap.io`;
      }
      return `HTTP ${status}`;
  }
}
