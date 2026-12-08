import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "ai-mcp-lab",
  version: "1.0.0",
});

server.tool(
  "greet",
  "Return a friendly greeting for a given name.",
  {
    name: z.string().min(1).max(80).describe("The name to greet"),
  },
  async ({ name }) => ({
    content: [
      {
        type: "text",
        text: `Hello, ${name}! Your first MCP tool is working.`,
      },
    ],
  }),
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error: unknown) => {
  // stdout is reserved for MCP protocol messages when using stdio.
  console.error("Failed to start MCP server:", error);
  process.exitCode = 1;
});
