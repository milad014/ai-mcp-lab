# Phase 2: Tools, resources, and prompts

This milestone implements all three primary server capability types.

## Tools

A tool is an operation a client can discover and invoke. `analyze_text` validates a string with Zod, applies a 50,000-character limit, and returns both a human-readable text block and `structuredContent` for programmatic consumers.

## Resources

A resource is read-oriented context identified by a URI. The server exposes `lab://learning/mcp-basics` as Markdown. Stable URIs let clients refer to context without embedding it in every tool call.

## Prompts

A prompt is a reusable instruction template. `review_code` accepts a code snippet and language, validates both, and returns a user message suitable for a code-review workflow.

## Verification

Run `npm test`, `npm run typecheck`, and `npm run build`. Unit tests cover empty input, whitespace and Windows line endings, and prompt composition.

## Design and safety decisions

- Business logic lives in `src/core.ts`, separate from MCP transport registration, so it can be tested without starting a server.
- Inputs have explicit size bounds to avoid unbounded payloads.
- The server does not execute submitted code or access local files.
- A prompt is instruction text, not a security boundary. Downstream agents must still treat supplied code and tool output as untrusted.
