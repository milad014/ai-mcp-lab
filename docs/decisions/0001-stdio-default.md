# ADR 0001: Keep stdio as the default MCP transport

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owners:** AI MCP Lab maintainers

## Context

AI MCP Lab is currently a locally launched learning server. Its primary consumers are desktop MCP hosts and local agent processes that start the server as a child process. The implementation and reproducible subprocess test use the official MCP stdio transport.

The roadmap also considers Streamable HTTP. Adding a network listener changes the threat model: the service becomes reachable beyond its parent process and needs explicit authentication, authorization, origin/host validation, session policy, request limits, and deployment controls. Merely switching transports would not provide those controls.

## Decision

Keep **stdio as the only supported and default transport** for the current learning server.

- The MCP host owns process startup, environment provisioning, and shutdown.
- JSON-RPC protocol messages remain on stdout; diagnostics go to stderr.
- The existing subprocess integration test is the transport acceptance check.
- Do not expose an unauthenticated HTTP listener or silently fall back between transports.
- A future Streamable HTTP implementation must be an explicit, separately reviewed feature with authentication and authorization designed before the listener is enabled.

## Consequences

### Positive

- Matches the local-host use case and existing client configuration.
- No network listener, remote attack surface, or session store is introduced.
- Host process lifecycle and environment boundaries remain explicit.
- The stdio subprocess test provides an end-to-end verification path.

### Trade-offs

- Remote clients cannot connect directly to this server.
- A hosted deployment requires a later HTTP transport milestone and its security controls.
- Stdio does not authenticate a local process; operating-system permissions and trust in the configured MCP host remain important.

## Revisit criteria

Revisit this decision when a concrete remote-hosting use case exists. Before enabling Streamable HTTP, require:

1. Authentication with credentials supplied out-of-band and never logged.
2. Server-side authorization for every capability and session.
3. Origin and Host validation to mitigate DNS rebinding and cross-origin abuse.
4. Bounded request bodies, connection/session limits, and timeouts.
5. Explicit session lifecycle, isolation, and cleanup.
6. Integration tests for unauthenticated requests, invalid origins, unauthorized tools, malformed payloads, and session isolation.
7. Deployment guidance for TLS termination, secret rotation, and network exposure.

## Verification

Run the existing stdio acceptance checks:

```bash
npm run typecheck
npm test
npm run build
npm run client:demo
```

The stdio integration test launches the real server process and exercises MCP initialization, discovery, invocation, and shutdown. This ADR records the transport choice; it does not claim that a remote HTTP transport exists.
