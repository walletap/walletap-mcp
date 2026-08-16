import { currentContext } from "./context.js";

export function getAuthHeaders(): Record<string, string> {
  // Request-scoped credentials win. `process.env` is the single-tenant stdio
  // fallback — in the hosted, multi-tenant server it is a shared slot that
  // concurrent requests race over. See context.ts.
  const apiKey = currentContext()?.apiKey || process.env.WALLETAP_API_KEY;

  if (!apiKey) {
    throw new Error(
      "No authentication configured. Set the WALLETAP_API_KEY environment variable."
    );
  }

  return { "X-API-Key": apiKey };
}
