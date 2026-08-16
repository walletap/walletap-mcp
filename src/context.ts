import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Per-request credentials, scoped to one async call chain.
 *
 * The stdio server is single-tenant: one process, one API key, and reading it
 * from `process.env` is correct there. The hosted server is not. It serves
 * every connector user from one deployment, and Vercel's Fluid Compute
 * deliberately reuses a warm function instance across CONCURRENT invocations —
 * so a process-global is shared mutable state between simultaneous users.
 *
 * The hosted server used to assign `process.env.WALLETAP_API_KEY` per request
 * and let `getAuthHeaders()` read it back later. Between those two points sits
 * an `await`, which is all it takes:
 *
 *     req A (user X)  env = keyX ─────────────┐
 *     req B (user Y)              env = keyY  │
 *     req A resumes, reads env ──> keyY  ─────┘   A now acts as user Y
 *
 * The visible symptom is a tool failing with "permission denied" or "not
 * found" on a resource the caller genuinely owns; the invisible one is a write
 * landing in the wrong tenant's account. AsyncLocalStorage gives each request
 * its own value with no shared slot to race over.
 *
 * `process.env` remains the fallback so the stdio binary is unaffected.
 */
export interface WalletapContext {
  apiKey: string;
  baseUrl?: string;
}

const storage = new AsyncLocalStorage<WalletapContext>();

/**
 * Run `fn` with `context` bound to its async call chain. Everything awaited
 * inside — including `walletapFetch` calls made after an `await` — observes
 * this context and no other request's.
 */
export function runWithContext<T>(context: WalletapContext, fn: () => T): T {
  return storage.run(context, fn);
}

/** The context for the in-flight request, or undefined outside one. */
export function currentContext(): WalletapContext | undefined {
  return storage.getStore();
}
