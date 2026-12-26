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

This starts an MCP server over **stdio**. It is intended to be launched by an MCP host/client, not opened as a normal HTTP website. Keep stdout reserved for protocol messages; write diagnostics to stderr. The transport choice is deliberate: see [ADR 0001 — stdio by default](docs/decisions/0001-stdio-default.md).

## Build and verify

The test command includes both root-level and nested tests. `src/protocol.integration.test.ts` exercises initialization, capability discovery, tool invocation, resource reads, prompt retrieval, and invalid-input handling over in-memory transports. `src/discovery.integration.test.ts` demonstrates schema-driven tool discovery, invocation by the discovered name, and unknown-tool rejection. `src/stdio.integration.test.ts` launches the real server as a child process and verifies stdio initialization, tool discovery, invocation, and clean shutdown. See [the discovery guide](docs/discovery-and-capabilities.md) and [stdio guide](docs/stdio-server.md).

```bash
npm run typecheck
npm test
npm run build
npm run client:demo
npm run check:stdio:production
```

## Capabilities

| Capability | Name / URI | What it demonstrates |
| --- | --- | --- |
| Tool | `greet` | Basic validated tool input |
| Tool | `analyze_text` | Zod validation and structured output |
| Tool | `github_get_public_repository` | Read-only public repository metadata |
| Tool | `github_list_public_issues` | Read-only public issue/task listing with state, label and assignee filters |
| Tool | `search_local_files` | Bounded, read-only search under an explicit local root |
| Resource | `lab://learning/mcp-basics` | Read-only context with a stable URI |
| Prompt | `review_code` | Reusable prompt with validated arguments |

## Learn MCP discovery and capabilities

Start with [Discovering MCP capabilities](docs/discovery-and-capabilities.md) to learn how a client discovers tools and their JSON Schemas before invoking them, and how Tools, Resources, and Prompts differ.

## Hybrid AI agent (Ollama + Cloud)

The project includes a provider-independent agent loop. It discovers MCP tools, asks the selected model which tools to call, executes those calls through the MCP client, and returns results to the model.

```bash
ollama pull qwen2.5:1.5b
AI_PROVIDER=ollama OLLAMA_MODEL=qwen2.5:1.5b npm run agent -- "Analyze this text: MCP makes tools discoverable."
AI_PROVIDER=cloud CLOUD_API_KEY=your-key CLOUD_MODEL=gpt-4o-mini npm run agent -- "Analyze this text: MCP makes tools discoverable."
npm run compare -- "Count the words in: MCP connects apps to tools."
npm run agent:check
```

Provider selection is explicit; the app never silently falls back to cloud. Restrict model-visible tools with `AI_ALLOWED_TOOLS=analyze_text,greet`. See [hybrid AI architecture](docs/hybrid-ai-architecture.md).

## Telegram assistant

Configure a bot token and explicit numeric chat allowlist before running:

```bash
TELEGRAM_BOT_TOKEN=your-bot-token TELEGRAM_ALLOWED_CHAT_IDS=-1001234567890 npm run telegram
```

The adapter reuses the same agent loop and conservative read-only tool allowlist. Telegram API calls have bounded request timeouts and respect process-shutdown cancellation. See [Telegram assistant security](docs/telegram-assistant.md).

## Integrations

- [Public GitHub integration](docs/github-readonly.md): unauthenticated, read-only public repository and issue access.
- [Task tracker](docs/task-tracker.md): bounded issue filters.
- [Local file search](docs/local-files-search.md): explicitly configured root, symlink skipping, extension and resource budgets.
- [Deployment and recovery](docs/deployment-recovery.md): hardened Linux systemd example for the long-running Telegram adapter.

## Safety notes

- Tool inputs are validated and bounded; `analyze_text` accepts at most 50,000 characters.
- Local file search is disabled unless `LOCAL_FILES_ROOT` is explicitly configured. It is not an OS sandbox.
- Treat tool output and resource content as untrusted data. Prompt-injection defenses are defense-in-depth, not a substitute for authorization.
- The shared agent loop enforces exact tool capabilities for trusted local-CLI and allowlisted Telegram-chat principals; see [tool authorization](docs/tool-authorization.md). This is not a remote login system: Telegram group membership is authorized at chat level, and remote HTTP must add real credential verification and server-side authorization.
- Apply host-side tool allowlists and approval gates. The interactive CLI approval mechanism is not suitable as authorization for unattended clients.

See [concepts](docs/concepts.md) and the [roadmap](docs/roadmap.md) for the learning path.
