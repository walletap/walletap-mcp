import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { zodToJsonSchema } from "zod-to-json-schema";
import { z } from "zod";
import { passesTools } from "./tools/passes.js";
import { templatesTools } from "./tools/templates.js";
import { filesTools } from "./tools/files.js";
import { locationsTools } from "./tools/locations.js";
import { subAccountsTools } from "./tools/sub-accounts.js";
import { utilityTools } from "./tools/utility.js";
import type { WalletapResult } from "./client.js";

type ToolDef = {
  name: string;
  description: string;
  schema: z.ZodObject<z.ZodRawShape>;
  annotations: { title: string; readOnlyHint?: boolean; destructiveHint?: boolean };
  handler: (params: Record<string, unknown>) => Promise<WalletapResult>;
};

const allTools: ToolDef[] = [
  ...passesTools,
  ...templatesTools,
  ...filesTools,
  ...locationsTools,
  ...subAccountsTools,
  ...utilityTools,
] as unknown as ToolDef[];

export function createServer(): McpServer {
  const server = new McpServer({
    name: "walletap",
    version: "0.1.0",
  });

  // Register all tools
  for (const tool of allTools) {
    server.tool(
      tool.name,
      tool.description,
      tool.schema.shape,
      tool.annotations,
      async (params) => {
        const result = await tool.handler(params as Record<string, unknown>);

        if (!result.ok) {
          return {
            content: [{ type: "text" as const, text: result.error }],
            isError: true,
          };
        }

        const text =
          typeof result.data === "string"
            ? result.data
            : JSON.stringify(result.data, null, 2);

        return {
          content: [{ type: "text" as const, text }],
        };
      }
    );
  }

  // Register API reference resource
  server.resource(
    "api-reference",
    "walletap://api-reference",
    { mimeType: "text/markdown" },
    async () => {
      const lines = [
        "# Walletap MCP Server — API Reference",
        "",
        "## Available Tools",
        "",
      ];

      for (const tool of allTools) {
        const schema = zodToJsonSchema(tool.schema);
        const props = (schema as { properties?: Record<string, { description?: string }> }).properties ?? {};
        const keys = Object.keys(props);
        const keyInputs = keys.slice(0, 4).join(", ") + (keys.length > 4 ? "..." : "");
        lines.push(`### ${tool.name}`);
        lines.push("");
        lines.push(tool.description);
        lines.push("");
        lines.push(`**Key inputs:** ${keyInputs || "none"}`);
        lines.push("");
      }

      return {
        contents: [
          {
            uri: "walletap://api-reference",
            mimeType: "text/markdown",
            text: lines.join("\n"),
          },
        ],
      };
    }
  );

  return server;
}
