// Run with `npm test` (builds first). Exercises dist/, the code that ships.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

import {
  checkHttpAccess,
  hostnameOfHostHeader,
  isLoopbackHost,
} from "../dist/http-auth.js";

const ENTRY = fileURLToPath(new URL("../dist/index.js", import.meta.url));

test("isLoopbackHost", () => {
  for (const host of ["127.0.0.1", "127.1.2.3", "localhost", "LOCALHOST", "::1", "[::1]"]) {
    assert.equal(isLoopbackHost(host), true, host);
  }
  for (const host of ["0.0.0.0", "::", "192.168.1.10", "example.com", "localhost.evil.com", "127.0.0.1.evil.com"]) {
    assert.equal(isLoopbackHost(host), false, host);
  }
});

test("hostnameOfHostHeader", () => {
  assert.equal(hostnameOfHostHeader("localhost:3001"), "localhost");
  assert.equal(hostnameOfHostHeader("127.0.0.1"), "127.0.0.1");
  assert.equal(hostnameOfHostHeader("[::1]:3001"), "[::1]");
  assert.equal(hostnameOfHostHeader("evil.example:3001"), "evil.example");
});

test("checkHttpAccess without a token admits only local, non-browser callers", () => {
  assert.equal(checkHttpAccess({ host: "localhost:3001" }, {}), null);
  assert.equal(checkHttpAccess({ host: "127.0.0.1:3001", origin: "http://localhost:5678" }, {}), null);
  assert.equal(checkHttpAccess({ host: "evil.example:3001" }, {})?.status, 403);
  assert.equal(checkHttpAccess({}, {})?.status, 403);
  assert.equal(checkHttpAccess({ host: "localhost:3001", origin: "https://evil.example" }, {})?.status, 403);
  assert.equal(checkHttpAccess({ host: "localhost:3001", origin: "not a url" }, {})?.status, 403);
});

test("checkHttpAccess with a token requires the bearer token", () => {
  const token = "s3cret-token-value";
  assert.equal(checkHttpAccess({ host: "mcp.example.com", authorization: `Bearer ${token}` }, { token }), null);
  assert.equal(checkHttpAccess({ host: "mcp.example.com", authorization: `bearer ${token}` }, { token }), null);
  assert.equal(checkHttpAccess({ host: "mcp.example.com" }, { token })?.status, 401);
  assert.equal(checkHttpAccess({ host: "mcp.example.com", authorization: "Bearer wrong" }, { token })?.status, 401);
  assert.equal(checkHttpAccess({ host: "mcp.example.com", authorization: token }, { token })?.status, 401);
  // A token never falls back to the local-only rule: right Host, no token → refused.
  assert.equal(checkHttpAccess({ host: "localhost:3001" }, { token })?.status, 401);
});

// ─── The real server ───────────────────────────────────────────────

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Start dist/index.js in HTTP mode; resolves once it listens, or with its exit code. */
function startServer(env) {
  const child = spawn(process.execPath, [ENTRY, "--transport", "http"], {
    env: { PATH: process.env.PATH, WALLETAP_API_KEY: "wt_test_dummy", ...env },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  const ready = new Promise((resolve) => {
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      if (stderr.includes("listening on")) resolve({ listening: true });
    });
    child.once("exit", (code) => resolve({ listening: false, code, stderr }));
  });
  return { child, ready };
}

function call(port, { path = "/mcp", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port, path, method: body ? "POST" : "GET", headers, setHost: false },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      }
    );
    req.once("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

const INITIALIZE = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "0" } },
});

const mcpHeaders = (port, extra = {}) => ({
  Host: `localhost:${port}`,
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
  ...extra,
});

test("listening on a public interface without a token is refused", async (t) => {
  const port = await freePort();
  const { child, ready } = startServer({ MCP_PORT: String(port), MCP_HOST: "0.0.0.0" });
  t.after(() => child.kill());
  const result = await ready;
  assert.equal(result.listening, false);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /MCP_AUTH_TOKEN/);
});

test("default: binds 127.0.0.1 and refuses foreign Host and Origin", async (t) => {
  const port = await freePort();
  const { child, ready } = startServer({ MCP_PORT: String(port) });
  t.after(() => child.kill());
  assert.equal((await ready).listening, true);

  const foreignHost = await call(port, { headers: mcpHeaders(port, { Host: `evil.example:${port}` }), body: INITIALIZE });
  assert.equal(foreignHost.status, 403);

  const browser = await call(port, { headers: mcpHeaders(port, { Origin: "https://evil.example" }), body: INITIALIZE });
  assert.equal(browser.status, 403);

  // A malformed Host used to throw inside the request handler and kill the process.
  const health = await call(port, { path: "/health", headers: { Host: "bad host" } });
  assert.equal(health.status, 200);

  const local = await call(port, { headers: mcpHeaders(port), body: INITIALIZE });
  assert.equal(local.status, 200, local.body);
  assert.match(local.body, /walletap/i);
});

test("with MCP_AUTH_TOKEN: any interface, bearer token required", async (t) => {
  const port = await freePort();
  const token = "test-token-0123456789abcdef";
  const { child, ready } = startServer({ MCP_PORT: String(port), MCP_HOST: "0.0.0.0", MCP_AUTH_TOKEN: token });
  t.after(() => child.kill());
  assert.equal((await ready).listening, true);

  const remoteHost = (extra) => mcpHeaders(port, { Host: `mcp.example.com:${port}`, ...extra });

  const missing = await call(port, { headers: remoteHost(), body: INITIALIZE });
  assert.equal(missing.status, 401);

  const wrong = await call(port, { headers: remoteHost({ Authorization: "Bearer nope" }), body: INITIALIZE });
  assert.equal(wrong.status, 401);

  const right = await call(port, { headers: remoteHost({ Authorization: `Bearer ${token}` }), body: INITIALIZE });
  assert.equal(right.status, 200, right.body);
});
