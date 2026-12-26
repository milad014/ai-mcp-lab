import test from "node:test";
import assert from "node:assert/strict";
import { readTelegramConfig, splitTelegramMessage, telegramRequestTimeoutMs } from "../telegram.js";

const validEnv = {
  TELEGRAM_BOT_TOKEN: "123456:abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNO",
  TELEGRAM_ALLOWED_CHAT_IDS: "-1001234567890,12345",
};

test("requires a valid bot token and explicit chat allowlist", () => {
  assert.throws(() => readTelegramConfig({}), /TELEGRAM_BOT_TOKEN/);
  assert.throws(() => readTelegramConfig({ ...validEnv, TELEGRAM_ALLOWED_CHAT_IDS: "" }), /ALLOWED_CHAT_IDS/);
  assert.throws(() => readTelegramConfig({ ...validEnv, TELEGRAM_ALLOWED_CHAT_IDS: "all" }), /numeric chat IDs/);
});

test("uses a read-only default tool allowlist and validates overrides", () => {
  const config = readTelegramConfig(validEnv);
  assert.deepEqual(config.allowedTools, ["analyze_text", "greet", "github_get_public_repository", "github_list_public_issues"]);
  assert.equal(config.allowedChatIds.has("-1001234567890"), true);
  assert.throws(() => readTelegramConfig({ ...validEnv, TELEGRAM_ALLOWED_TOOLS: "../../shell" }), /valid tool names/);
  assert.throws(() => readTelegramConfig({ ...validEnv, TELEGRAM_ALLOWED_TOOLS: "" }), /valid tool names/);
});

test("bounds long-poll duration", () => {
  assert.equal(readTelegramConfig({ ...validEnv, TELEGRAM_POLL_SECONDS: "20" }).pollSeconds, 20);
  assert.throws(() => readTelegramConfig({ ...validEnv, TELEGRAM_POLL_SECONDS: "21" }), /between 1 and 20/);
});

test("splits long Telegram messages without dropping content", () => {
  const input = "alpha beta\ngamma delta epsilon";
  const chunks = splitTelegramMessage(input, 12);
  assert.ok(chunks.every((chunk) => chunk.length <= 12));
  assert.equal(chunks.join(" ").replace(/\s+/gu, " "), input.replace(/\s+/gu, " "));
  assert.deepEqual(splitTelegramMessage(""), ["(empty response)"]);
  assert.throws(() => splitTelegramMessage("x", 5000), /maxLength/);
});

test("bounds Telegram API requests while allowing the configured long poll to finish", () => {
  assert.equal(telegramRequestTimeoutMs("sendMessage", { chat_id: 1 }), 10_000);
  assert.equal(telegramRequestTimeoutMs("getUpdates", { timeout: 20 }), 30_000);
  assert.throws(() => telegramRequestTimeoutMs("getUpdates", { timeout: 0 }), /between 1 and 20/);
  assert.throws(() => telegramRequestTimeoutMs("getUpdates", { timeout: 21 }), /between 1 and 20/);
});
