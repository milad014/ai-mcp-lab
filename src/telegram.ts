import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createModelProvider, type AgentTool } from "./ai/providers.js";
import { runAgentLoop } from "./agent/loop.js";
import { createTrustedPrincipal } from "./agent/authorization.js";

const API_ORIGIN = "https://api.telegram.org";
const SAFE_DEFAULT_TOOLS = ["analyze_text", "greet", "github_get_public_repository", "github_list_public_issues"];
const MAX_MESSAGE_LENGTH = 4000;
const MAX_POLL_SECONDS = 20;
const DEFAULT_API_TIMEOUT_MS = 10_000;
const POLL_TIMEOUT_GRACE_MS = 10_000;

interface TelegramUpdate {
  update_id: number;
  message?: { text?: string; chat?: { id?: number }; from?: { is_bot?: boolean } };
}

interface TelegramApiResponse<T> { ok: boolean; result: T; description?: string; }

export interface TelegramConfig {
  token: string;
  allowedChatIds: Set<string>;
  allowedTools: string[];
  pollSeconds: number;
}

export function readTelegramConfig(env: NodeJS.ProcessEnv = process.env): TelegramConfig {
  const token = env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  if (!/^\d{6,15}:[A-Za-z0-9_-]{20,}$/u.test(token)) throw new Error("TELEGRAM_BOT_TOKEN is missing or malformed");
  const chatIds = (env.TELEGRAM_ALLOWED_CHAT_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  if (!chatIds.length || chatIds.some((id) => !/^-?\d{1,20}$/u.test(id))) throw new Error("TELEGRAM_ALLOWED_CHAT_IDS must contain one or more numeric chat IDs");
  const pollSeconds = Number(env.TELEGRAM_POLL_SECONDS ?? 20);
  if (!Number.isInteger(pollSeconds) || pollSeconds < 1 || pollSeconds > MAX_POLL_SECONDS) throw new Error("TELEGRAM_POLL_SECONDS must be an integer between 1 and 20");
  const allowedTools = (env.TELEGRAM_ALLOWED_TOOLS ?? SAFE_DEFAULT_TOOLS.join(",")).split(",").map((name) => name.trim()).filter(Boolean);
  if (!allowedTools.length || allowedTools.some((name) => !/^[a-z][a-z0-9_]{0,63}$/u.test(name))) throw new Error("TELEGRAM_ALLOWED_TOOLS must contain valid tool names");
  return { token, allowedChatIds: new Set(chatIds), allowedTools: [...new Set(allowedTools)], pollSeconds };
}

export function splitTelegramMessage(message: string, maxLength = MAX_MESSAGE_LENGTH): string[] {
  if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 4096) throw new Error("maxLength must be between 1 and 4096");
  const chunks: string[] = [];
  let remaining = message.trim();
  while (remaining.length > maxLength) {
    let splitAt = remaining.lastIndexOf("\n", maxLength);
    if (splitAt < Math.floor(maxLength * 0.5)) splitAt = remaining.lastIndexOf(" ", maxLength);
    if (splitAt < 1) splitAt = maxLength;
    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks.length ? chunks : ["(empty response)"];
}

export function telegramRequestTimeoutMs(method: string, body: Record<string, unknown>): number {
  if (method === "getUpdates") {
    const pollSeconds = body.timeout;
    if (!Number.isInteger(pollSeconds) || (pollSeconds as number) < 1 || (pollSeconds as number) > MAX_POLL_SECONDS) {
      throw new Error("Telegram getUpdates timeout must be an integer between 1 and 20 seconds");
    }
    return (pollSeconds as number) * 1000 + POLL_TIMEOUT_GRACE_MS;
  }
  return DEFAULT_API_TIMEOUT_MS;
}

async function telegramRequest<T>(token: string, method: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const timeoutMs = telegramRequestTimeoutMs(method, body);
  const requestController = new AbortController();
  const abortFromCaller = () => requestController.abort(signal?.reason);
  if (signal?.aborted) abortFromCaller();
  else signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = setTimeout(() => requestController.abort(new Error(`Telegram ${method} request timed out after ${timeoutMs}ms`)), timeoutMs);
  try {
    const response = await fetch(`${API_ORIGIN}/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: requestController.signal,
    });
    const payload = await response.json() as TelegramApiResponse<T>;
    if (!response.ok || !payload.ok) throw new Error(`Telegram ${method} failed: ${payload.description ?? response.statusText}`);
    return payload.result;
  } catch (error) {
    if (requestController.signal.aborted && !signal?.aborted) {
      throw new Error(`Telegram ${method} request timed out after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

async function main() {
  const config = readTelegramConfig();
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  const client = new Client({ name: "ai-mcp-lab-telegram", version: "1.6.0" });
  const transport = new StdioClientTransport({ command: process.execPath, args: [resolve(process.cwd(), "dist/index.js")], cwd: process.cwd(), stderr: "inherit" });
  let offset = 0;
  try {
    await client.connect(transport);
    const discovered = await client.listTools();
    const available: AgentTool[] = discovered.tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
    const unknown = config.allowedTools.filter((name) => !available.some((tool) => tool.name === name));
    if (unknown.length) throw new Error("TELEGRAM_ALLOWED_TOOLS contains unavailable tools: " + unknown.join(", "));
    const tools = available.filter((tool) => config.allowedTools.includes(tool.name));
    const provider = createModelProvider();
    console.error(`Telegram assistant started; provider=${provider.name}; allowedTools=${tools.map((tool) => tool.name).join(",")}; authorizedChats=${config.allowedChatIds.size}`);

    while (!controller.signal.aborted) {
      let updates: TelegramUpdate[];
      try {
        updates = await telegramRequest<TelegramUpdate[]>(config.token, "getUpdates", { offset, timeout: config.pollSeconds, allowed_updates: ["message"] }, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) break;
        console.error("Telegram polling failed:", error instanceof Error ? error.message : "unknown error");
        await new Promise((resolveDelay) => setTimeout(resolveDelay, 1500));
        continue;
      }

      for (const update of updates) {
        offset = Math.max(offset, update.update_id + 1);
        const message = update.message;
        if (!message) continue;
        const chatId = message.chat?.id;
        if (chatId === undefined || !config.allowedChatIds.has(String(chatId)) || message.from?.is_bot || typeof message.text !== "string") continue;
        const question = message.text.trim();
        if (!question || question.length > 8000) {
          await telegramRequest(config.token, "sendMessage", { chat_id: chatId, text: "Please send a text message between 1 and 8,000 characters." }, controller.signal);
          continue;
        }
        if (question === "/start" || question === "/help") {
          await telegramRequest(config.token, "sendMessage", { chat_id: chatId, text: "AI MCP Lab assistant is ready. Send a question to use the approved read-only MCP tools." }, controller.signal);
          continue;
        }
        try {
          // The allowlisted Telegram chat is the authenticated principal boundary.
          // Group chats authorize the chat as a whole, not individual members.
          const principal = createTrustedPrincipal(`telegram-chat:${chatId}`, "telegram-chat", tools.map((tool) => tool.name));
          const result = await runAgentLoop({
            principal, provider, tools, question,
            maxSteps: 6,
            maxToolCalls: 8,
            maxToolResultChars: 8000,
            signal: controller.signal,
            callTool: (name, args) => client.callTool({ name, arguments: args }),
          });
          for (const chunk of splitTelegramMessage(result.answer)) {
            await telegramRequest(config.token, "sendMessage", { chat_id: chatId, text: chunk, disable_web_page_preview: true }, controller.signal);
          }
        } catch (error) {
          if (controller.signal.aborted) break;
          console.error("Telegram request processing failed:", error instanceof Error ? error.message : "unknown error");
          await telegramRequest(config.token, "sendMessage", { chat_id: chatId, text: "I could not complete that request. Please try again with a shorter question." }, controller.signal);
        }
      }
    }
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
    await client.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  main().catch((error: unknown) => { console.error("Telegram assistant failed:", error instanceof Error ? error.message : error); process.exitCode = 1; });
}
