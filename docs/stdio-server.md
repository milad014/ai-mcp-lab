# Running and verifying the stdio MCP server

The starter server uses MCP's stdio transport. An MCP host launches `dist/index.js` as a child process and exchanges JSON-RPC messages over the child's stdin/stdout pipes. It is not an HTTP service and should not be started as a background daemon independently of its host.

## Run it

```bash
npm install
npm run build
npm start
```

The final command waits for an MCP host to connect. For a complete local demonstration, use:

```bash
npm run client:demo
```

## Reproducible subprocess smoke test

```bash
npm test
```

`src/stdio.integration.test.ts` launches `src/index.ts` in a separate Node.js process using the installed `tsx` loader, then uses the official `StdioClientTransport` to initialize, discover `analyze_text`, and invoke it. The test also closes the client and checks that the child process has exited. It uses a minimal child environment and caps the transport read buffer.

The in-memory protocol tests remain useful for fast protocol-level coverage; this test adds the process and stdio boundary that an in-memory transport cannot exercise.

## Operational and security notes

- **stdout is protocol-only.** Never use `console.log` or write banners/progress output to stdout in a stdio server. Use `console.error` for diagnostics.
- The MCP host owns the server process lifecycle. Closing the client closes the child process; do not wrap this stdio process in a separate always-on systemd service unless a host is intentionally supervising it.
- Keep the server environment minimal. The smoke test explicitly passes only `NODE_ENV`; production hosts should pass only the environment variables required by enabled tools.
- Do not expose local file search unless `LOCAL_FILES_ROOT` is intentionally configured to a narrow directory. OS permissions remain the security boundary.
- Treat tool arguments and results as untrusted. Keep tool allowlists and authorization in the host/application layer; stdio transport itself does not authenticate a local process.
- A passing local subprocess test does not verify a particular desktop host's configuration or OS-specific process behavior. Validate the exact host configuration on each target platform.

## Compiled production acceptance check

Run `npm run check:stdio:production`. This builds the TypeScript entrypoint and launches the compiled JavaScript with Node, using only an explicit production environment. It verifies initialization, discovery, invocation and child shutdown without loading the TSX development loader. It does not prove OS-level network isolation or authenticate the local host; stdio remains a local process boundary, not a remote access mechanism. See [ADR 0001](decisions/0001-stdio-default.md) for the HTTP revisit criteria.
