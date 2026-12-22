# Discovering MCP capabilities

An MCP client should discover what a server supports instead of assuming that every server exposes the same tools. This is capability negotiation in day-to-day client code.

## Discover tools, inspect the schema, then invoke

The SDK client exposes the server's tool catalog:

```ts
const { tools } = await client.listTools();
const selected = tools.find((tool) => tool.name === "analyze_text");

if (!selected) {
  throw new Error("The connected server does not expose analyze_text");
}

console.log(selected.description);
console.log(selected.inputSchema);

const result = await client.callTool({
  name: selected.name,
  arguments: { text: "Discover first, invoke second." },
});
```

The important sequence is:

1. Call `listTools()` after the connection is initialized.
2. Select a tool from the returned catalog.
3. Inspect its description and JSON Schema before constructing arguments.
4. Call `callTool()` with the discovered name and arguments.
5. Check `isError` and handle structured content deliberately.

A discovery response is metadata, not authorization. A host must still apply its own tool allowlist and approval policy before exposing or invoking capabilities. Never let a model's choice of tool name bypass host-side policy.

## Tools, Resources, and Prompts

| Capability | Client operation | Intended use | Example in this lab |
| --- | --- | --- | --- |
| **Tool** | `listTools()`, `callTool()` | A model-requested operation with validated input | `analyze_text` |
| **Resource** | `listResources()`, `readResource()` | Read-oriented context addressed by URI | `lab://learning/mcp-basics` |
| **Prompt** | `listPrompts()`, `getPrompt()` | A reusable, parameterized message template | `review_code` |

These capabilities are complementary, not interchangeable. A resource is not a command, a prompt is not a trusted policy boundary, and a tool result is not automatically safe to follow as instructions.

## Reproducible verification

Run:

```bash
npm run typecheck
npm test
npm run build
npm run client:demo
```

`src/discovery.integration.test.ts` uses the official SDK client against an in-memory MCP transport. It verifies schema discovery, invocation using the discovered tool descriptor, and rejection of an unknown tool. The existing protocol integration test also covers resource reads and prompt retrieval; the stdio integration test covers the real child-process transport.

## Security and failure handling

- Treat server-provided names, descriptions, schemas, and results as untrusted protocol data.
- Apply an application-owned allowlist before making tools available to an LLM.
- Validate arguments on the server even if the client inspected the advertised schema; client-side checks are not a security boundary.
- Handle missing tools, server errors, timeouts, and capability changes without retrying arbitrary operations blindly.
- Do not interpret text returned by a tool, resource, or prompt as permission to invoke another tool.
- This lab's demo is intentionally read-only by default; approval and authorization remain host responsibilities.
