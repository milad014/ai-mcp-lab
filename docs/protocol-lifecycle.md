# MCP protocol lifecycle: host, client, server, and capabilities

This lab uses the official TypeScript SDK on both sides of an MCP connection. The integration test creates a linked in-memory transport pair, so it exercises protocol messages and SDK validation without launching a subprocess or making a network request.

## Roles

- **Host:** the user-facing AI application. It owns user interaction, model selection, policy, and the lifecycle of client connections.
- **Client:** the protocol participant managed by the host. It initializes a connection, negotiates protocol capabilities, and sends requests to one server.
- **Server:** the process/service that advertises capabilities and handles requests. In this repository `createMcpServer()` constructs the server; the CLI entry point connects it over stdio.

## Lifecycle demonstrated by the integration test

1. The host creates a client and chooses a transport. The test uses `InMemoryTransport.createLinkedPair()`; the CLI demo uses stdio.
2. Client and server exchange the MCP initialize handshake, including protocol version and capability declarations.
3. The client sends `notifications/initialized` through the SDK and can inspect the negotiated server version/capabilities.
4. The client discovers tools, resources, and prompts using their respective list methods.
5. The client invokes `analyze_text`, reads `lab://learning/mcp-basics`, and retrieves `review_code`.
6. Invalid tool input is rejected at the protocol boundary and represented as an MCP tool error; the server's Zod schema remains authoritative.

## Reproduce

```bash
npm install
npm run typecheck
npm test
npm run build
```

The protocol tests are in `src/protocol.integration.test.ts`. They are intentionally in-memory: they verify protocol behavior, not OS process isolation, stdio framing under failure, remote transport authentication, or deployment networking.

## Security notes

- Client discovery is not authorization. Hosts must apply their own tool allowlists and approval policy.
- Tool schemas are validated server-side; never rely solely on a model-generated argument schema.
- Resource contents and tool results are untrusted data and may contain prompt injection.
- In-memory transport is test infrastructure, not an authenticated production transport.
- The stdio entry point reserves stdout for protocol messages and sends diagnostics to stderr.
