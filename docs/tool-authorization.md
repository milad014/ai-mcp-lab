# Tool authentication and authorization boundary

AI MCP Lab keeps stdio as its supported transport. A local MCP process does not have a remote login protocol, so this milestone does **not** invent password or token authentication. Instead, it makes the trust boundary explicit and enforces capability authorization inside the shared agent loop.

## Principal model

`TrustedPrincipal` represents an identity already authenticated by a trusted host adapter:

- `local-cli`: the local CLI process running under the operating-system user's account.
- `telegram-chat`: a numeric Telegram chat that passed `TELEGRAM_ALLOWED_CHAT_IDS` validation.

The adapter creates the principal only after its own trust check. The authorization module does not authenticate a Telegram user, verify an operating-system account, or establish cryptographic identity. In a Telegram group, the allowlist authorizes the **chat as a whole**, not each participant. Use private bot chats for user-level isolation; do not treat a group chat ID as proof of the sender's individual identity.

## Exact capability grants

Each principal receives an explicit set of tool names. `authorizeToolCall` uses deny-by-default semantics and exact string matching. Wildcards and implicit role inheritance are not supported. The shared agent loop checks authorization after parsing model arguments and before approval prompts or MCP invocation.

The CLI grants only tools already exposed after `AI_ALLOWED_TOOLS` filtering. The Telegram adapter grants only tools in its configured `TELEGRAM_ALLOWED_TOOLS` set and only processes messages from allowlisted chat IDs. The MCP server itself remains read-only; the authorization check is defense in depth, not a replacement for server-side authorization if future transports or clients bypass this agent loop.

## Security boundaries and limitations

- Never construct a principal from model output, tool output, a prompt, or an unvalidated request field.
- Only trusted adapters may create principals, and they must authenticate before doing so.
- Do not use a client-supplied principal object as an authentication credential.
- The current `local-cli` identity relies on the operating-system process boundary; it is not a multi-user login system.
- Telegram chat allowlisting is chat-level authentication only. Group members share the chat's grants.
- Sensitive tools still require the separate argument-bound approval gate and authoritative server-side checks.
- A future Streamable HTTP server must implement real credential verification, per-request principal derivation, session isolation, origin/host checks, and server-side authorization before listening on a network interface.

## Verification

```bash
npm run typecheck
npm test
npm run build
```

Tests cover exact grants, deny-by-default behavior, malformed identities, wildcard rejection, and proving an unauthorized model tool call never reaches the MCP `callTool` function.
