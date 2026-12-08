import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { analyzeText, buildReviewPrompt } from "./core.js";

const server = new McpServer({ name: "ai-mcp-lab", version: "1.3.0" });

server.registerTool(
  "greet",
  {
    title: "Greet someone",
    description: "Return a friendly greeting for a given name.",
    inputSchema: { name: z.string().trim().min(1).max(80).describe("The name to greet") },
  },
  async ({ name }) => ({
    content: [{ type: "text", text: `Hello, ${name}! Your first MCP tool is working.` }],
  }),
);

server.registerTool(
  "analyze_text",
  {
    title: "Analyze text",
    description: "Count characters, non-whitespace characters, words, lines, and estimated reading time.",
    inputSchema: { text: z.string().max(50_000).describe("Text to analyze (maximum 50,000 characters)") },
    outputSchema: {
      characters: z.number(),
      charactersWithoutWhitespace: z.number(),
      words: z.number(),
      lines: z.number(),
      readingTimeMinutes: z.number(),
    },
  },
  async ({ text }) => {
    const result = analyzeText(text);
    return {
      content: [{ type: "text", text: `Words: ${result.words}; characters: ${result.characters}; lines: ${result.lines}; estimated reading time: ${result.readingTimeMinutes} min.` }],
      structuredContent: { ...result },
    };
  },
);

server.registerResource(
  "mcp-learning-notes",
  "lab://learning/mcp-basics",
  {
    title: "MCP learning notes",
    description: "A concise reference to MCP tools, resources, and prompts.",
    mimeType: "text/markdown",
  },
  async (uri) => ({
    contents: [{
      uri: uri.href,
      mimeType: "text/markdown",
      text: [
        "# MCP building blocks",
        "",
        "- **Tools** let a model request an action or computation.",
        "- **Resources** expose read-oriented context through stable URIs.",
        "- **Prompts** provide reusable, parameterized instruction templates.",
        "- **Host** is the AI application; it manages the client connection and user experience.",
        "- **Client** maintains a protocol connection to an MCP server.",
        "- **Server** exposes capabilities using the MCP protocol.",
        "",
        "Treat tool arguments and returned content as untrusted input. Validate inputs and require explicit approval before destructive actions.",
      ].join("\n"),
    }],
  }),
);

server.registerPrompt(
  "review_code",
  {
    title: "Code review",
    description: "Generate a structured, pragmatic code-review instruction for a snippet.",
    argsSchema: {
      code: z.string().min(1).max(20_000).describe("Code snippet to review"),
      language: z.string().trim().min(1).max(40).default("typescript").describe("Programming language"),
    },
  },
  async ({ code, language }) => ({
    description: `Review ${language} code for correctness, maintainability, and security.`,
    messages: [{ role: "user", content: { type: "text", text: buildReviewPrompt(code, language) } }],
  }),
);

async function main() {
  await server.connect(new StdioServerTransport());
}

main().catch((error: unknown) => {
  // stdout is reserved for MCP protocol messages when using stdio.
  console.error("Failed to start MCP server:", error);
  process.exitCode = 1;
});
