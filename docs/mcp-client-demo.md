# MCP client: connect, discover, and invoke

`src/client.ts` is a real MCP client built with the SDK's `Client` and `StdioClientTransport`.

## Run it

```bash
npm run client:demo
# Or pass your own text to the analyze_text tool:
npm run client:demo -- "MCP clients can discover server capabilities dynamically."
```

The demo starts the compiled server as a child process, completes MCP initialization, and discovers tools, resources, and prompts at runtime. It then:

1. Finds `analyze_text` from the discovered tool list and invokes it.
2. Reads `lab://learning/mcp-basics` after discovering the resource.
3. Requests the `review_code` prompt with sample TypeScript code.
4. Closes the client connection in a `finally` block.

## Important design points

- The client does not assume the server's tool list; it calls `listTools`, `listResources`, and `listPrompts`.
- It uses the current Node executable (`process.execPath`) and an absolute server entrypoint.
- The stdio transport is process-based. Do not write application logs to the server's stdout because stdout carries JSON-RPC messages.
- This is a deterministic integration demo, not an LLM agent: no model is making autonomous tool choices yet.

## Troubleshooting

- Run `npm run build` first if you want to start the client directly with `node dist/client.js`.
- Use Node.js 20 or newer.
- If the server exits during startup, inspect the stderr output from the child process.
