import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { analyzeText } from "./core.js";
import { createModelProvider, type AgentTool } from "./ai/providers.js";
import { runAgentLoop } from "./agent/loop.js";
import { createTrustedPrincipal } from "./agent/authorization.js";

/** A deliberately small, explicit direct dispatcher for the demo's read-only tools. */
export async function callDirectTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case "analyze_text": {
      if (typeof args.text !== "string" || args.text.length > 50_000) throw new Error("text must be a string of at most 50,000 characters");
      return analyzeText(args.text);
    }
    case "greet": {
      if (typeof args.name !== "string" || !args.name.trim() || args.name.trim().length > 80) throw new Error("name must contain 1–80 characters");
      return { greeting: `Hello, ${args.name.trim()}! Your first MCP tool is working.` };
    }
    default:
      throw new Error(`Direct demo does not implement tool '${name}'`);
  }
}

async function main() {
  const question = process.argv.slice(2).join(" ").trim();
  if (!question) throw new Error('Usage: npm run compare -- "Ask a question that can use analyze_text or greet"');
  const provider = createModelProvider();
  const client = new Client({ name: "ai-mcp-lab-comparison", version: "1.4.0" });
  const transport = new StdioClientTransport({ command: process.execPath, args: [resolve(process.cwd(), "dist/index.js")], cwd: process.cwd(), stderr: "inherit" });

  try {
    await client.connect(transport);
    const listed = await client.listTools();
    const tools: AgentTool[] = listed.tools
      .filter((tool) => tool.name === "analyze_text" || tool.name === "greet")
      .map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
    if (tools.length !== 2) throw new Error("Comparison requires both analyze_text and greet from the MCP server");

    console.log(`Provider: ${provider.name}`);
    console.log("Each path gets a separate model request; latency includes model inference and tool execution.");

    const directStart = performance.now();
    const principal = createTrustedPrincipal("local-compare", "local-cli", tools.map((tool) => tool.name));
    const direct = await runAgentLoop({ principal, provider, tools, question, callTool: callDirectTool });
    const directMs = performance.now() - directStart;

    const mcpStart = performance.now();
    const mcp = await runAgentLoop({ principal, provider, tools, question, callTool: async (name, args) => client.callTool({ name, arguments: args }) });
    const mcpMs = performance.now() - mcpStart;

    console.log("\n=== Direct function calling ===");
    console.log(JSON.stringify({ answer: direct.answer, modelSteps: direct.steps, toolCalls: direct.toolCalls, elapsedMs: Math.round(directMs) }, null, 2));
    console.log("\n=== MCP tool calling ===");
    console.log(JSON.stringify({ answer: mcp.answer, modelSteps: mcp.steps, toolCalls: mcp.toolCalls, elapsedMs: Math.round(mcpMs) }, null, 2));
    console.log("\nInterpretation: direct calls avoid protocol transport and are simplest inside one application. MCP adds a standard boundary for discovery and execution across hosts/processes; this small demo is educational, not a statistically controlled benchmark.");
  } finally {
    await client.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  main().catch((error: unknown) => {
    console.error("Comparison failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
