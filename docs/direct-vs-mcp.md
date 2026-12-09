# Direct tool calling vs MCP

Run the same agent loop twice, using the same selected model provider and the same discovered tool schemas:

```bash
npm run compare -- "Count the words in: MCP connects AI applications to tools."
```

The first run dispatches to a small in-process TypeScript function (`callDirectTool`). The second sends the call through an MCP Client to the separately running stdio MCP Server. Both paths use the same `runAgentLoop`, and both are restricted to the demo's `analyze_text` and `greet` tools.

## What the comparison teaches

| Concern | Direct function call | MCP |
| --- | --- | --- |
| Tool discovery | Application code must know the functions | Client discovers server tools at runtime |
| Execution boundary | Same process | Protocol boundary; here, a child process over stdio |
| Reuse | Usually tied to the application | A server can be reused by different MCP hosts |
| Operational overhead | Lower for a small single app | Adds transport, protocol and server lifecycle concerns |
| Best fit | Private internal functions | Shared integrations and interoperable tool providers |

## Reading the timings correctly

The CLI reports elapsed time for each complete agent run. Each path triggers a separate model request, so model inference variability, tool selection and local model warm-up can dominate the small transport difference. Do not treat one run as a benchmark or conclude that MCP itself is slower from these numbers. Repeat with the same warm model and controlled conditions for performance work.

## Safety boundaries

- The direct dispatcher has an explicit two-tool allowlist; it does not dynamically execute arbitrary names.
- Both tools validate their inputs and are read-only computations.
- The MCP path uses the server's own schemas and Zod validation.
- No shell, filesystem, network-fetch or destructive tools are included.
- The comparison sends the question and tool results to the selected provider. With a cloud provider, that data leaves the machine; choose Ollama when it must remain local.
