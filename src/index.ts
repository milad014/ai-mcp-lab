import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { analyzeText, buildReviewPrompt } from "./core.js";
import { getPublicRepository, listPublicIssues } from "./github/public.js";
import { searchLocalFiles } from "./files/search.js";

export function createMcpServer(): McpServer {
  const server = new McpServer({ name: "ai-mcp-lab", version: "1.7.0" });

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

server.registerTool(
  "github_get_public_repository",
  {
    title: "Get public GitHub repository",
    description: "Read public repository metadata from GitHub. No authentication or write access is used.",
    inputSchema: {
      owner: z.string().trim().min(1).max(39).regex(/^[A-Za-z0-9-]+$/u),
      repo: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_.-]+$/u),
    },
  },
  async ({ owner, repo }) => {
    try {
      const result = await getPublicRepository(owner, repo);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: { ...result } };
    } catch (error) {
      return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "GitHub request failed" }] };
    }
  },
);

server.registerTool(
  "github_list_public_issues",
  {
    title: "List public GitHub issues",
    description: "List public GitHub tasks/issues (not pull requests), optionally filtered by state, labels, and assignee. Read-only; maximum 20 items.",
    inputSchema: {
      owner: z.string().trim().min(1).max(39).regex(/^[A-Za-z0-9-]+$/u),
      repo: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_.-]+$/u),
      limit: z.number().int().min(1).max(20).default(10),
      state: z.enum(["open", "closed", "all"]).default("all"),
      labels: z.array(z.string().trim().min(1).max(50)).max(10).default([]),
      assignee: z.string().trim().min(1).max(39).optional(),
    },
  },
  async ({ owner, repo, limit, state, labels, assignee }) => {
    try {
      const result = await listPublicIssues(owner, repo, { limit, state, labels, assignee });
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: { issues: result.map((issue) => ({ ...issue })), count: result.length } };
    } catch (error) {
      return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "GitHub request failed" }] };
    }
  },
);

server.registerTool(
  "search_local_files",
  {
    title: "Search local text files",
    description: "Search readable text files under the explicitly configured LOCAL_FILES_ROOT. Read-only, bounded, and symlinks are skipped.",
    inputSchema: {
      query: z.string().trim().min(1).max(200).describe("Literal case-insensitive text to find"),
      limit: z.number().int().min(1).max(20).default(10),
    },
  },
  async ({ query, limit }) => {
    try {
      const root = process.env.LOCAL_FILES_ROOT;
      if (!root) throw new Error("Local file search is disabled: configure LOCAL_FILES_ROOT explicitly");
      const result = await searchLocalFiles(root, query, limit);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: { ...result, matches: result.matches.map((match) => ({ ...match })) } };
    } catch (error) {
      return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "Local file search failed" }] };
    }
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

  return server;
}

async function main() {
  await createMcpServer().connect(new StdioServerTransport());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    // stdout is reserved for MCP protocol messages when using stdio.
    console.error("Failed to start MCP server:", error);
    process.exitCode = 1;
  });
}
