# Telegram assistant

The Telegram adapter is a small long-polling host for the existing AI agent loop. It connects to the local MCP server over stdio and uses whichever model provider is explicitly selected with `AI_PROVIDER`.

## Configure and run

```bash
TELEGRAM_BOT_TOKEN=your-bot-token \
TELEGRAM_ALLOWED_CHAT_IDS=-1001234567890 \
npm run telegram
```

Optional settings:

| Variable | Default | Boundary |
| --- | --- | --- |
| `TELEGRAM_POLL_SECONDS` | `20` | integer 1–20 |
| `TELEGRAM_ALLOWED_TOOLS` | `analyze_text,greet,github_get_public_repository,github_list_public_issues` | comma-separated names discovered from the MCP server |

Provider settings (`AI_PROVIDER`, Ollama or Cloud variables) are shared with the CLI agent. Keep tokens in the process environment or a secret manager; never commit them. Stop the process with Ctrl+C or SIGTERM.

## Message flow

1. Telegram `getUpdates` long polling receives message updates.
2. Updates are acknowledged by advancing the in-memory offset.
3. Only messages from `TELEGRAM_ALLOWED_CHAT_IDS` are processed.
4. The adapter sends the text to the shared agent loop with a six-step limit, eight tool calls and bounded tool results.
5. The answer is split into Telegram-sized messages and sent with `sendMessage`.

## Security boundaries

- A bot token is mandatory and must match the expected token shape. It is never printed.
- An explicit numeric chat-ID allowlist is mandatory. Unauthorized chats are ignored without a response.
- The default tool allowlist contains only text analysis, greeting and public read-only GitHub tools. Local file search is excluded by default because it can disclose workspace content.
- Tool overrides are checked against tools actually discovered from the MCP server; unknown names stop startup.
- The adapter does not register webhook endpoints, execute shell commands, or expose tools that mutate external state by default.
- Incoming text is capped at 8,000 characters; agent steps, tool calls and tool-result sizes are bounded. Outgoing text is chunked to stay below Telegram's message limit.
- Polling is sequential and the update offset is held in memory. Restarting may replay a small number of updates; the adapter does not persist conversation history or offset.
- Every Telegram API request has a bounded timeout. `getUpdates` receives the configured long-poll duration plus a 10-second network grace period; send and other API calls are capped at 10 seconds. Process shutdown cancellation is combined with the timeout, so a stalled request cannot keep the adapter alive indefinitely.
- Telegram and model-provider network requests require outbound HTTPS. Use a dedicated bot, rotate its token if exposed, restrict who can access the allowlisted chat, and run under a least-privilege OS account.
- Chat allowlisting is not user identity verification inside a group: every participant able to post in an allowed group can send requests. Use a private chat or a separate authorization layer for sensitive workflows.

The automated tests cover configuration validation, message chunking, and request-timeout calculation. A live Telegram token and chat are intentionally not required for tests; perform a controlled smoke test in a private test chat before production use.
