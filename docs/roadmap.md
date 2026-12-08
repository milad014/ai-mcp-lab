# AI + MCP Learning Roadmap

## Phase 1 — MCP foundations
- [ ] Understand Host, Client, Server, and capability negotiation
- [ ] Run the starter stdio server
- [ ] Inspect tool discovery and invocation
- [ ] Learn Tools vs Resources vs Prompts

## Phase 2 — Build useful servers
- [ ] Create tools with Zod validation
- [ ] Return structured content and useful errors
- [ ] Expose resources with stable URIs
- [ ] Add reusable prompt templates
- [ ] Test tool logic

## Phase 3 — Clients and AI agents
- [ ] Connect to a local MCP server
- [ ] Discover tools dynamically
- [ ] Build a small agent loop with tool calling
- [ ] Handle multiple tool calls and failures
- [ ] Compare direct API tool calling with MCP

## Phase 4 — Real integrations
- [ ] Build a GitHub read-only server
- [ ] Build a local-files search server with strict path boundaries
- [ ] Integrate a task or ticket system
- [ ] Connect a local model through an agent runtime
- [ ] Build a Telegram assistant backed by approved MCP tools

## Phase 5 — Production readiness
- [ ] Choose stdio or Streamable HTTP intentionally
- [ ] Add authentication and authorization where applicable
- [ ] Add timeouts, cancellation, and rate limits
- [ ] Add structured logs and observability
- [ ] Threat-model prompt injection and untrusted tool output
- [ ] Require approval for destructive actions
- [ ] Document deployment and recovery

## Definition of done
Each milestone includes a working implementation, a reproducible check, run instructions, and notes about security and failure cases.
