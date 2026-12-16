import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

/**
 * Who may talk to the HTTP transport.
 *
 * Every request is answered with the business's own WALLETAP_API_KEY, so the
 * HTTP mode must decide who the caller is before it hands the request to MCP:
 *
 *   - With MCP_AUTH_TOKEN set, every /mcp request needs
 *     `Authorization: Bearer <token>`. This is how n8n, Make, Zapier and other
 *     remote clients connect.
 *   - Without a token, the server only listens on loopback, and it rejects
 *     requests whose Host or Origin is not loopback. A web page the user has
 *     open can reach 127.0.0.1 through DNS rebinding; its Host header and its
 *     Origin still name the attacker's site, so this check stops it.
 *
 * Listening on any other interface without a token is refused at startup.
 */

const LOOPBACK_NAMES = new Set(["localhost", "::1", "[::1]"]);

/** True for a hostname or bind address that only this machine can reach. */
export function isLoopbackHost(host: string): boolean {
  const name = host.trim().toLowerCase();
  return LOOPBACK_NAMES.has(name) || /^127(\.\d{1,3}){3}$/.test(name);
}

/** The hostname part of a Host header: `localhost:3001` → `localhost`, `[::1]:3001` → `[::1]`. */
export function hostnameOfHostHeader(hostHeader: string): string {
  const value = hostHeader.trim();
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    return end === -1 ? value : value.slice(0, end + 1);
  }
  const colon = value.indexOf(":");
  return colon === -1 ? value : value.slice(0, colon);
}

function tokensMatch(given: string, expected: string): boolean {
  // Hash both sides so timingSafeEqual gets equal lengths and the comparison
  // time says nothing about the token's length or prefix.
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export interface AccessDenied {
  status: 401 | 403;
  message: string;
}

/**
 * Decide whether a request to /mcp may proceed. Returns null when it may,
 * otherwise the status and message to answer with.
 */
export function checkHttpAccess(
  headers: IncomingHttpHeaders,
  options: { token?: string }
): AccessDenied | null {
  if (options.token) {
    const header = headers.authorization ?? "";
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match || !tokensMatch(match[1].trim(), options.token)) {
      return { status: 401, message: "Missing or invalid bearer token." };
    }
    return null;
  }

  const hostHeader = headers.host;
  if (!hostHeader || !isLoopbackHost(hostnameOfHostHeader(hostHeader))) {
    return {
      status: 403,
      message: "Only local requests are accepted. Set MCP_AUTH_TOKEN to allow remote clients.",
    };
  }

  const origin = headers.origin;
  if (origin) {
    let originHost: string;
    try {
      originHost = new URL(origin).hostname;
    } catch {
      return { status: 403, message: "Invalid Origin header." };
    }
    if (!isLoopbackHost(originHost)) {
      return {
        status: 403,
        message: "Requests from web pages are not accepted. Set MCP_AUTH_TOKEN to allow remote clients.",
      };
    }
  }

  return null;
}
