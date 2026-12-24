import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createModelProvider, type AgentTool } from "./ai/providers.js";
import { diagnoseProvider } from "./ai/diagnostics.js";
import { runAgentLoop } from "./agent/loop.js";
import { createTrustedPrincipal } from "./agent/authorization.js";
import { ConsoleAgentLogger } from "./agent/logger.js";
import { OneTimeApproval, readApprovalRequiredTools, type ToolApprovalRequest } from "./agent/approval.js";
async function main() {
  const question = process.argv.slice(2).join(" ").trim();
  if (!question) throw new Error('Usage: npm run agent -- "Ask your assistant something"');
  const provider = createModelProvider();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once("SIGINT", cancel);
  process.once("SIGTERM", cancel);
  if (process.argv[2] === "--check-provider") {
    const diagnostic = await diagnoseProvider(provider);
    console.log(JSON.stringify(diagnostic, null, 2));
    if (!diagnostic.ok) process.exitCode = 1;
    return;
  }
  const serverPath = resolve(process.cwd(), "dist/index.js");
  const client = new Client({ name: "ai-mcp-lab-agent", version: "1.4.0" });
  const transport = new StdioClientTransport({ command: process.execPath, args: [serverPath], cwd: process.cwd(), stderr: "inherit" });
  try {
    await client.connect(transport);
    const discovered = await client.listTools();
    const discoveredTools: AgentTool[] = discovered.tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
    const allowlist = (process.env.AI_ALLOWED_TOOLS ?? "").split(",").map((name) => name.trim()).filter(Boolean);
    const allowed = allowlist.length ? new Set(allowlist) : undefined;
    const tools = allowed ? discoveredTools.filter((tool) => allowed.has(tool.name)) : discoveredTools;
    const unknown = allowlist.filter((name) => !discoveredTools.some((tool) => tool.name === name));
    if (unknown.length) throw new Error("AI_ALLOWED_TOOLS contains unknown tools: " + unknown.join(", "));
    console.log("AI provider: " + provider.name);
    console.log("MCP tools discovered: " + (tools.map((tool) => tool.name).join(", ") || "none"));
    const logger = new ConsoleAgentLogger();
    const approvalRequiredTools = readApprovalRequiredTools(process.env.AI_APPROVAL_REQUIRED_TOOLS);
    for (const name of approvalRequiredTools) if (!tools.some((tool) => tool.name === name)) throw new Error(`AI_APPROVAL_REQUIRED_TOOLS references a tool not exposed to this agent: ${name}`);
    const approveToolCall = async (request: ToolApprovalRequest): Promise<boolean> => {
      const challenge = new OneTimeApproval(request);
      const terminal = createInterface({ input: stdin, output: stdout });
      try {
        console.log(`\nApproval required for tool: ${request.toolName}`);
        console.log(`Argument fingerprint: ${request.argumentFingerprint}`);
        console.log("No tool arguments are displayed. Approval expires after 60 seconds.");
        const response = await terminal.question(`Type APPROVE ${request.argumentFingerprint} to authorize this exact call: `);
        return challenge.consume(response);
      } finally { terminal.close(); }
    };
    const principal = createTrustedPrincipal("local-cli", "local-cli", tools.map((tool) => tool.name));
    const result = await runAgentLoop({
      principal, provider, tools, question,
      maxSteps: Number(process.env.AI_MAX_STEPS ?? 8),
      maxToolResultChars: Number(process.env.AI_MAX_TOOL_RESULT_CHARS ?? 12000),
      maxToolCalls: Number(process.env.AI_MAX_TOOL_CALLS ?? 20),
      signal: controller.signal,
      approvalRequiredTools,
      approveToolCall,
      callTool: (name, args) => client.callTool({ name, arguments: args }),
      onEvent: (event) => logger.log(event),
    });
    console.log("\n" + result.answer);
  } finally { process.removeListener("SIGINT", cancel); process.removeListener("SIGTERM", cancel); await client.close(); }
}
main().catch((error: unknown) => { console.error("Agent failed:", error instanceof Error ? error.message : error); process.exitCode = 1; });
