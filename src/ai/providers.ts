export type ChatRole = "system" | "user" | "assistant" | "tool";

export interface ChatMessage {
  role: ChatRole;
  content: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
}

export interface AgentTool {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

export interface ChatRequest {
  messages: ChatMessage[];
  tools: AgentTool[];
  temperature?: number;
  signal?: AbortSignal;
}

export interface ChatResponse {
  message: ChatMessage;
  finishReason?: string;
}

export interface ModelProvider {
  readonly name: string;
  chat(request: ChatRequest): Promise<ChatResponse>;
}

interface ProviderConfig {
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs: number;
}

function parseToolCalls(value: unknown): ChatMessage["tool_calls"] {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((item, index): NonNullable<ChatMessage["tool_calls"]> => {
    if (!item || typeof item !== "object") return [];
    const call = item as Record<string, unknown>;
    const fn = call.function as Record<string, unknown> | undefined;
    if (!fn || typeof fn.name !== "string" || !fn.name.trim()) return [];
    const args = fn.arguments;
    let normalized: string;
    if (typeof args === "string") {
      try {
        const parsed = JSON.parse(args) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
        normalized = JSON.stringify(parsed);
      } catch { return []; }
    } else if (args && typeof args === "object" && !Array.isArray(args)) normalized = JSON.stringify(args);
    else normalized = "{}";
    return [{ id: typeof call.id === "string" && call.id ? call.id : "ollama-call-" + (index + 1), type: "function", function: { name: fn.name, arguments: normalized } }];
  });
}

async function requestJson(url: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<Record<string, unknown>> {
  if (signal?.aborted) throw new Error("Operation cancelled");
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = setTimeout(() => controller.abort(new Error("Provider request timed out")), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const body = await response.text();
    const maxResponseChars = 2000000;
    if (body.length > maxResponseChars) throw new Error("Model provider response exceeded the configured character limit");
    let parsed: unknown;
    try { parsed = body ? JSON.parse(body) : {}; } catch { parsed = { raw: body.slice(0, 500) }; }
    if (!response.ok) {
      const detail = parsed && typeof parsed === "object" ? JSON.stringify(parsed) : String(parsed);
      throw new Error(`Model provider returned HTTP ${response.status}: ${detail.slice(0, 800)}`);
    }
    if (!parsed || typeof parsed !== "object") throw new Error("Model provider returned an invalid JSON response");
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (signal?.aborted) throw new Error("Operation cancelled");
    if (error instanceof Error && error.name === "AbortError") throw new Error(`Model provider request timed out after ${timeoutMs}ms`);
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

export class OllamaProvider implements ModelProvider {
  readonly name = "ollama";
  constructor(private readonly config: ProviderConfig) {}

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const payload = await requestJson(`${this.config.baseUrl.replace(/\/$/u, "")}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: this.config.model,
        stream: false,
        messages: request.messages.map((message) => ({
          role: message.role,
          content: message.content,
          ...(message.tool_calls ? { tool_calls: message.tool_calls.map((call) => ({
            function: { name: call.function.name, arguments: safeJsonParse(call.function.arguments) },
          })) } : {}),
        })),
        tools: request.tools.map((tool) => ({
          type: "function",
          function: { name: tool.name, description: tool.description ?? "", parameters: tool.inputSchema },
        })),
        options: request.temperature === undefined ? undefined : { temperature: request.temperature },
      }),
    }, this.config.timeoutMs, request.signal);

    const message = payload.message as Record<string, unknown> | undefined;
    if (!message) throw new Error("Ollama response did not contain a message");
    return {
      message: {
        role: "assistant",
        content: typeof message.content === "string" ? message.content : "",
        tool_calls: parseToolCalls(message.tool_calls),
      },
      finishReason: typeof payload.done_reason === "string" ? payload.done_reason : undefined,
    };
  }
}

export class OpenAICompatibleProvider implements ModelProvider {
  readonly name = "cloud";
  constructor(private readonly config: ProviderConfig) {
    if (!config.apiKey) throw new Error("CLOUD_API_KEY is required when AI_PROVIDER=cloud");
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const payload = await requestJson(`${this.config.baseUrl.replace(/\/$/u, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: request.messages,
        tools: request.tools.map((tool) => ({
          type: "function",
          function: { name: tool.name, description: tool.description ?? "", parameters: tool.inputSchema },
        })),
        tool_choice: "auto",
        temperature: request.temperature,
      }),
    }, this.config.timeoutMs, request.signal);

    const choices = payload.choices as Array<Record<string, unknown>> | undefined;
    const choice = choices?.[0];
    const message = choice?.message as Record<string, unknown> | undefined;
    if (!message) throw new Error("Cloud response did not contain choices[0].message");
    return {
      message: {
        role: "assistant",
        content: typeof message.content === "string" ? message.content : "",
        tool_calls: parseToolCalls(message.tool_calls),
      },
      finishReason: typeof choice?.finish_reason === "string" ? choice.finish_reason : undefined,
    };
  }
}

function safeJsonParse(value: string): unknown {
  try { return JSON.parse(value); } catch { return {}; }
}

export interface ProviderEnvironment {
  provider: "ollama" | "cloud";
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs: number;
}

function validateBaseUrl(value: string, variableName: string): string {
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error(variableName + " must be a valid absolute URL"); }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error(variableName + " must use http or https");
  if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error(variableName + " must not contain credentials, query parameters, or a fragment");
  return value.replace(/\/+$/u, "");
}

export function readProviderEnvironment(env: NodeJS.ProcessEnv = process.env): ProviderEnvironment {
  const provider = (env.AI_PROVIDER ?? "ollama").toLowerCase();
  if (provider !== "ollama" && provider !== "cloud") {
    throw new Error("AI_PROVIDER must be either 'ollama' or 'cloud'");
  }
  const timeoutMs = Number(env.AI_TIMEOUT_MS ?? 120_000);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 300_000) {
    throw new Error("AI_TIMEOUT_MS must be an integer between 1000 and 300000");
  }
  return provider === "ollama" ? {
    provider,
    baseUrl: validateBaseUrl(env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434", "OLLAMA_BASE_URL"),
    model: env.OLLAMA_MODEL ?? "qwen2.5:1.5b",
    timeoutMs,
  } : {
    provider,
    baseUrl: validateBaseUrl(env.CLOUD_API_BASE_URL ?? "https://api.openai.com/v1", "CLOUD_API_BASE_URL"),
    model: env.CLOUD_MODEL ?? "gpt-4o-mini",
    apiKey: env.CLOUD_API_KEY,
    timeoutMs,
  };
}

export function createModelProvider(env: NodeJS.ProcessEnv = process.env): ModelProvider {
  const config = readProviderEnvironment(env);
  return config.provider === "ollama"
    ? new OllamaProvider(config)
    : new OpenAICompatibleProvider(config);
}
