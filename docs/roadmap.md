# AI + MCP Learning Roadmap

## Phase 1 — MCP foundations
- [x] Understand Host, Client, Server, and capability negotiation (in-memory protocol handshake and capability integration tests)
- [x] Run the starter stdio server (subprocess smoke test using the official StdioClientTransport)
- [x] Inspect tool discovery and invocation (discover tool descriptors and JSON Schema before invoking by the returned name; integration tests cover unknown-tool rejection)
- [x] Learn Tools vs Resources vs Prompts (capability comparison guide and protocol integration coverage for listing and using each)

## Phase 2 — Build useful servers
- [x] Create tools with Zod validation
- [x] Return structured content and useful errors
- [x] Expose resources with stable URIs
- [x] Add reusable prompt templates
- [x] Test tool logic

## Phase 3 — Clients and AI agents
- [x] Connect to a local MCP server
- [x] Discover tools dynamically
- [x] Build a small agent loop with tool calling
- [x] Handle multiple tool calls and failures
- [x] Compare direct function calling with MCP tool calling (reproducible CLI demo)
- [x] Add interchangeable Ollama and OpenAI-compatible cloud providers

## Phase 4 — Real integrations
- [x] Build a GitHub read-only server (public repository metadata and issue listing)
- [x] Build a local-files search server with strict path boundaries (explicit root, symlink skipping, extension and resource budgets)
- [x] Integrate a read-only task/ticket source using filtered GitHub Issues (state, labels, assignee)
- [x] Connect a local model through an agent runtime (Ollama)
- [x] Add an OpenAI-compatible cloud model adapter
- [x] Build a Telegram polling assistant backed by an explicit chat allowlist and approved read-only MCP tools
- [x] Bound Telegram API request duration and preserve graceful shutdown cancellation (long-poll-aware timeout plus bounded send requests)

## Phase 5 — Production readiness
- [x] Choose stdio or Streamable HTTP intentionally (ADR 0001 selects stdio for local host-managed execution; HTTP is deferred until its authentication and network threat model are implemented)
- [x] Add an explicit trusted-principal and exact-capability authorization boundary for local CLI and allowlisted Telegram chats (authentication remains adapter/OS-bound; remote HTTP authentication is not claimed)
- [ ] Implement Streamable HTTP only if a concrete remote-hosting use case justifies the additional attack surface
- [x] Add bounded provider timeouts and agent execution limits
- [x] Add cancellation and per-run tool-call budgets (shared time-window rate limiting remains a deployment concern)
- [x] Add structured logs and basic provider diagnostics
- [x] Add tool allowlisting and reject malformed model tool arguments
- [x] Add a prompt-injection threat model, untrusted tool-result envelope, and adversarial agent-loop tests
- [x] Add an exact-argument, one-time approval gate for explicitly configured sensitive tools (CLI; server-side authorization remains required)
- [x] Document deployment and recovery (hardened systemd example, secret handling, journald operations, upgrades, rollback, and recovery checklist)

## Transport follow-up
- [x] Verify the compiled production stdio entrypoint without the development loader (dedicated build-and-smoke command)

## Definition of done
Each milestone includes a working implementation, a reproducible check, run instructions, and notes about security and failure cases.
