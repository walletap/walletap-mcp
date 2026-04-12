#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./server.js";
import { createServer as createHttpServer } from "node:http";

const args = process.argv.slice(2);
const transportFlag = args.includes("--transport")
  ? args[args.indexOf("--transport") + 1]
  : "stdio";

async function main() {
  const server = createServer();

  if (transportFlag === "http") {
    const port = parseInt(process.env.MCP_PORT ?? "3001", 10);
    const host = process.env.MCP_HOST ?? "0.0.0.0";

    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => crypto.randomUUID() });

    const httpServer = createHttpServer(async (req, res) => {
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

      if (url.pathname === "/mcp" || url.pathname === "/mcp/sse") {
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
      console.error(`  POST /mcp     — JSON-RPC`);
      console.error(`  GET  /mcp/sse — Server-Sent Events`);
      console.error(`  GET  /health  — Health check`);
    });
  } else {
    // stdio mode (default)
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Walletap MCP server running on stdio");
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
