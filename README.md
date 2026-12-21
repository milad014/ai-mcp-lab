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

The test command includes both root-level and nested tests. `src/protocol.integration.test.ts` uses paired in-memory transports to exercise a real MCP initialize handshake, capability discovery, tool invocation, resource reads, prompt retrieval, and invalid-input handling without network access. `src/stdio.integration.test.ts` additionally launches the real stdio server as a child process and verifies initialization, tool discovery, invocation, and clean shutdown. See [`docs/stdio-server.md`](docs/stdio-server.md) for details.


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
| Tool | `github_get_public_repository` | Read-only public repository metadata |
| Tool | `github_list_public_issues` | Read-only public issue/task listing with state, label and assignee filters (excludes pull requests) |
| Tool | `search_local_files` | Bounded, read-only search under an explicit local root |
| Resource | `lab://learning/mcp-basics` | Read-only context with a stable URI |
| Prompt | `review_code` | Reusable prompt with validated arguments |

## Hybrid AI agent (Ollama + Cloud)

The project includes a provider-independent agent loop. It discovers MCP tools, asks the selected model which tools to call, executes those calls through the MCP client, and returns results to the model.

```bash
# Local Ollama (default)
ollama pull qwen2.5:1.5b
AI_PROVIDER=ollama OLLAMA_MODEL=qwen2.5:1.5b npm run agent -- "Analyze this text: MCP makes tools discoverable."

# OpenAI-compatible cloud API
AI_PROVIDER=cloud CLOUD_API_KEY=your-key CLOUD_MODEL=gpt-4o-mini npm run agent -- "Analyze this text: MCP makes tools discoverable."

# Compare direct function calls with MCP (two model runs)
npm run compare -- "Count the words in: MCP connects apps to tools."

# Check provider connectivity without starting an MCP session
npm run agent:check
```

The runtime validates provider URLs, bounds provider response payloads, rejects malformed tool-call arguments, and emits structured logs without prompts, tool arguments, or credentials. Configure `AI_APPROVAL_REQUIRED_TOOLS=tool_a,tool_b` to require interactive, one-time approval for selected tools; the CLI binds approval to a fingerprint of the exact tool name and arguments and fails closed if approval is unavailable. Agent limits are bounded in code; SIGINT/SIGTERM cancels active provider requests, and AI_MAX_TOOL_CALLS caps tool invocations per run. The provider diagnostic command probes the selected model endpoint.

See .env.example and [`docs/hybrid-ai-architecture.md`](docs/hybrid-ai-architecture.md) for configuration and architecture. Provider selection is explicit: the app never silently falls back to cloud. Restrict model-visible tools with AI_ALLOWED_TOOLS=analyze_text,greet; an empty value exposes all discovered tools.

## Telegram assistant

Run the optional Telegram polling adapter after configuring a bot token and an explicit chat allowlist:

```bash
TELEGRAM_BOT_TOKEN=your-bot-token \
TELEGRAM_ALLOWED_CHAT_IDS=-1001234567890 \
npm run telegram
```

The adapter reuses the same provider and MCP agent loop. It only accepts messages from configured numeric chat IDs, ignores bot messages and non-text updates, and exposes a conservative read-only tool allowlist by default. See [`docs/telegram-assistant.md`](docs/telegram-assistant.md) for deployment, configuration and security details.

## Public GitHub integration

The MCP server exposes two read-only GitHub tools. They use the public GitHub REST API without credentials: `github_get_public_repository` and `github_list_public_issues`. The latter returns at most 20 issues and filters pull requests. Requests use a fixed `api.github.com` origin, an 8-second timeout, and bounded response bodies. No repository write, issue creation, or authenticated account access is implemented.

See [`docs/github-readonly.md`](docs/github-readonly.md) for repository lookup details and [`docs/task-tracker.md`](docs/task-tracker.md) for task filters and security boundaries.

## Local files search

Configure a narrow directory explicitly before starting the server:

```bash
LOCAL_FILES_ROOT=/absolute/path/to/project npm run dev
```

The tool is disabled without this setting. It skips symlinks, hidden paths, dependency/build directories, and non-allowlisted file types; it enforces scan and result budgets. See [`docs/local-files-search.md`](docs/local-files-search.md) before enabling it.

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
- The local-files tool is read-only and disabled unless `LOCAL_FILES_ROOT` is explicitly configured. Scope that root narrowly and use OS permissions; it is not an OS sandbox. The optional AI agent makes outbound requests only to the explicitly selected model provider.
- Treat tool output and resource content as untrusted data in downstream agents. The agent adds an explicit untrusted-data envelope and prompt-injection policy; these are defense-in-depth, not a substitute for server-side authorization or human approval. See [`docs/prompt-injection-threat-model.md`](docs/prompt-injection-threat-model.md) and [`docs/tool-approval.md`](docs/tool-approval.md).
- Tools listed in `AI_APPROVAL_REQUIRED_TOOLS` require an exact, one-time interactive approval before execution. This is a CLI safeguard, not a substitute for server-side authorization; do not expose write-capable tools to unattended Telegram or other clients.

## Deployment and recovery

A hardened Linux systemd example for the long-running Telegram adapter, secret-file permissions, upgrades, rollback, journald diagnostics, and recovery is available in [`docs/deployment-recovery.md`](docs/deployment-recovery.md). The stdio MCP server is launched by its host/client and is not a standalone HTTP daemon.

See [`docs/concepts.md`](docs/concepts.md) and [`docs/roadmap.md`](docs/roadmap.md) for the learning path.
