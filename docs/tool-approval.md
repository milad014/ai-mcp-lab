# Explicit tool approval

AI MCP Lab includes an opt-in approval gate in the shared agent loop. Configure a comma-separated list of tool names:

```bash
AI_APPROVAL_REQUIRED_TOOLS=repo_update,repo_delete npm run agent -- "Update the repository description"
```

When a selected tool is requested, the CLI displays its name and a 16-character SHA-256 fingerprint derived from the exact tool name and canonicalized JSON arguments. It does not print arguments, which may contain sensitive data. The operator must type `APPROVE <fingerprint>` within 60 seconds. Approval is consumed once and cannot authorize changed arguments or another tool. A missing handler, incorrect response, expired challenge, or input error denies execution.

## Security boundaries

- The gate is opt-in and applies only to names explicitly listed in `AI_APPROVAL_REQUIRED_TOOLS`.
- The CLI verifies configured names are present in its already-filtered tool allowlist; configuration mistakes fail startup.
- Approval is checked immediately before dispatch in the shared agent loop. Denied calls are returned to the model as failed tool results and are not executed.
- The fingerprint is a binding/display mechanism, not an identity credential or cryptographic signature. It does not prove who typed the approval.
- This interactive handler is unsuitable for unattended Telegram, services, or multi-user deployments. Those clients must supply their own authenticated, out-of-band approval UX and server-side authorization.
- MCP server-side authorization remains authoritative. Never rely on model instructions or a client-only gate to protect destructive operations.
- No destructive tools are added by this milestone; existing integrations remain read-only.

## Verification

```bash
npm run typecheck
npm test
npm run build
```

Tests cover stable fingerprints, argument binding, one-time consumption, invalid configuration, denial, and fail-closed behavior when no approval handler is provided.
