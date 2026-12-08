# AI MCP Lab

A practical TypeScript learning lab for the [Model Context Protocol (MCP)](https://modelcontextprotocol.io/). The project grows through small, tested milestones: protocol foundations, useful servers, clients and agents, real integrations, and production readiness.

## Requirements

- Node.js 20+
- npm

## Run locally

```bash
npm install
npm run dev
```

This starts an MCP server over **stdio**. It is intended to be launched by an MCP host/client, not opened as a normal HTTP website. Keep stdout reserved for protocol messages; write diagnostics to stderr.

## Build and verify

```bash
npm run typecheck
npm test
npm run build
npm start
```

## Capabilities

| Capability | Name / URI | What it demonstrates |
| --- | --- | --- |
| Tool | `greet` | Basic validated tool input |
| Tool | `analyze_text` | Zod validation and structured output |
| Resource | `lab://learning/mcp-basics` | Read-only context with a stable URI |
| Prompt | `review_code` | Reusable prompt with validated arguments |

## Connect from an MCP client

Example `mcpServers` entry (adjust the absolute path for your machine):

```json
{
  "mcpServers": {
    "ai-mcp-lab": {
      "command": "node",
      "args": ["/absolute/path/to/ai-mcp-lab/dist/index.js"]
    }
  }
}
```

## Safety notes

- Tool inputs are validated and bounded; `analyze_text` accepts at most 50,000 characters.
- This starter has no filesystem, shell, network, or credential access.
- Treat tool output and resource content as untrusted data in downstream agents.
- Add authorization and explicit human approval before introducing tools that modify external state.

See [`docs/concepts.md`](docs/concepts.md) and [`docs/roadmap.md`](docs/roadmap.md) for the learning path.
