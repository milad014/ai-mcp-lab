import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

async function main() {
  const serverPath = resolve(process.cwd(), "dist/index.js");
  const sampleText = process.argv.slice(2).join(" ") || "MCP lets AI applications discover tools, read resources, and reuse prompts.";

  const client = new Client({ name: "ai-mcp-lab-demo-client", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    cwd: process.cwd(),
    stderr: "inherit",
  });

  try {
    await client.connect(transport);
    const server = client.getServerVersion();
    console.log("Connected to:", server?.name ?? "unknown server", server?.version ?? "");

    // Discover capabilities at runtime instead of hard-coding the tool catalog.
    const [tools, resources, prompts] = await Promise.all([
      client.listTools(),
      client.listResources(),
      client.listPrompts(),
    ]);

    console.log("\nDiscovered tools:", tools.tools.map((tool) => tool.name));
    console.log("Discovered resources:", resources.resources.map((resource) => resource.uri));
    console.log("Discovered prompts:", prompts.prompts.map((prompt) => prompt.name));

    const analyzer = tools.tools.find((tool) => tool.name === "analyze_text");
    if (!analyzer) throw new Error("The connected server does not expose analyze_text");

    const analysis = await client.callTool({ name: analyzer.name, arguments: { text: sampleText } });
    console.log("\nTool result:", JSON.stringify(analysis.structuredContent ?? analysis.content, null, 2));

    const notesResource = resources.resources.find((resource) => resource.uri === "lab://learning/mcp-basics");
    if (notesResource) {
      const notes = await client.readResource({ uri: notesResource.uri });
      const firstText = notes.contents.find((item): item is typeof item & { text: string } => "text" in item);
      console.log("\nResource preview:", firstText?.text.slice(0, 180) ?? "No text content");
    }

    const reviewPrompt = prompts.prompts.find((prompt) => prompt.name === "review_code");
    if (reviewPrompt) {
      const prompt = await client.getPrompt({
        name: reviewPrompt.name,
        arguments: { code: "const total = price * quantity;", language: "typescript" },
      });
      console.log("\nPrompt generated:", prompt.messages.length, "message(s)");
    }
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error("MCP client demo failed:", error);
  process.exitCode = 1;
});
