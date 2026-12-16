#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./server.js";
import { createServer as createHttpServer } from "node:http";
import { checkHttpAccess, isLoopbackHost } from "./http-auth.js";

const args = process.argv.slice(2);
const transportFlag = args.includes("--transport")
  ? args[args.indexOf("--transport") + 1]
  : "stdio";

async function main() {
  if (transportFlag === "http") {
    const port = parseInt(process.env.MCP_PORT ?? "3001", 10);
    const host = process.env.MCP_HOST?.trim() || "127.0.0.1";
    const token = process.env.MCP_AUTH_TOKEN?.trim() || undefined;

    // Every request is served with this business's API key, so an open port
    // would hand that key's powers to anyone who can reach it.
    if (!token && !isLoopbackHost(host)) {
      console.error(
        `Refusing to listen on ${host} without MCP_AUTH_TOKEN.\n` +
          `Set MCP_AUTH_TOKEN to a long random secret and send it as ` +
          `"Authorization: Bearer <token>" from your client, or leave MCP_HOST ` +
          `unset to listen on 127.0.0.1 only.`
      );
      process.exit(1);
    }

    const server = createServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => crypto.randomUUID() });

    const httpServer = createHttpServer(async (req, res) => {
      // The path alone decides routing; building the URL from the Host header
      // threw on a malformed Host and took the process down.
      const url = new URL(req.url ?? "/", "http://localhost");

      if (url.pathname === "/mcp" || url.pathname === "/mcp/sse") {
        const denied = checkHttpAccess(req.headers, { token });
        if (denied) {
          res.writeHead(denied.status, {
            "Content-Type": "application/json",
            ...(denied.status === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
          });
          res.end(JSON.stringify({ error: denied.message }));
          return;
        }
        await transport.handleRequest(req, res);
      } else if (url.pathname === "/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok", server: "walletap-mcp" }));
      } else {
        res.writeHead(404);
        res.end("Not found");
      }
    });

    await server.connect(transport);

    httpServer.listen(port, host, () => {
      console.error(`Walletap MCP server listening on http://${host}:${port}`);
      console.error(
        token
          ? `  Clients must send "Authorization: Bearer <MCP_AUTH_TOKEN>"`
          : `  Local requests only (set MCP_AUTH_TOKEN to allow remote clients)`
      );
      console.error(`  POST /mcp     — JSON-RPC`);
      console.error(`  GET  /mcp/sse — Server-Sent Events`);
      console.error(`  GET  /health  — Health check`);
    });
  } else {
    // stdio mode (default)
    const server = createServer();
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Walletap MCP server running on stdio");
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
