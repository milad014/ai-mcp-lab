# Hybrid AI architecture

AI MCP Lab supports two interchangeable model providers behind one small TypeScript interface:

- **Ollama**: local inference through Ollama's `/api/chat` endpoint. Default provider; no cloud credential is needed.
- **Cloud**: OpenAI Chat Completions-compatible endpoint. Configure its base URL, API key, and model through environment variables. This also supports compatible gateways, subject to their tool-calling format.

The `agent` CLI connects to the existing MCP server over stdio, discovers its tools at runtime, exposes those schemas to the selected model, executes returned tool calls through the MCP client, and sends tool results back to the model until it produces a final answer.

## Select a provider

```bash
# Local (default)
AI_PROVIDER=ollama OLLAMA_MODEL=qwen2.5:1.5b npm run agent -- "Analyze this sentence: MCP connects AI apps to tools."

# Cloud
AI_PROVIDER=cloud \
CLOUD_API_KEY=your-key \
CLOUD_MODEL=gpt-4o-mini \
npm run agent -- "Analyze this sentence: MCP connects AI apps to tools."
```

Copy `.env.example` as a reference. The application currently reads environment variables directly; it deliberately does not load `.env` files or add a dotenv dependency. Do not commit real credentials. In PowerShell, set the same variables with `$env:NAME="value"` before running the command.

## Request flow

```text
User prompt
   |
   v
Agent loop ---- discovers tools ----> MCP Server (stdio)
   |
   v
ModelProvider interface
   |                         |
   v                         v
OllamaProvider         OpenAICompatibleProvider
   |                         |
   +------ tool calls -------+
              |
              v
        MCP Client executes the discovered tool
              |
              v
        Tool result is returned to the model
              |
              v
          Final answer
```

## Safety and current boundaries

- Provider selection is explicit; no automatic cloud fallback occurs. This avoids silently sending prompts or tool results to a remote service.
- Cloud credentials are read from the process environment and are never printed by the CLI.
- Requests have a configurable timeout (`AI_TIMEOUT_MS`, 1,000–300,000 ms).
- The agent only invokes tools discovered from the connected MCP server; tool arguments are JSON-parsed and server-side Zod validation remains authoritative.
- The loop is capped at eight model turns and tool results at 12,000 serialized characters.
- Tool output is treated as untrusted context. The current demo server exposes harmless learning tools only. Add human approval and authorization before connecting tools that mutate files, repositories, infrastructure, or accounts.
- Ollama models vary in tool-calling quality. Use a tool-capable model and ensure it is available locally (`ollama pull qwen2.5:1.5b` is one possible starting point).

## Provider compatibility

The cloud adapter targets the OpenAI Chat Completions request/response shape at `<base-url>/chat/completions`; it is not the newer Responses API. Ollama uses `/api/chat`. Both adapters normalize tool calls into the same internal message format so the agent loop is provider-independent.
