import test from "node:test";
import assert from "node:assert/strict";
import { createModelProvider, readProviderEnvironment } from "./providers.js";

test("defaults to local Ollama without requiring a cloud key", () => {
  const config = readProviderEnvironment({});
  assert.equal(config.provider, "ollama");
  assert.equal(config.baseUrl, "http://127.0.0.1:11434");
  assert.equal(config.model, "qwen2.5:1.5b");
  assert.equal(createModelProvider({}).name, "ollama");
});

test("creates a cloud-compatible provider only when a key is configured", () => {
  assert.throws(() => createModelProvider({ AI_PROVIDER: "cloud" }), /CLOUD_API_KEY/);
  const provider = createModelProvider({ AI_PROVIDER: "cloud", CLOUD_API_KEY: "test-key" });
  assert.equal(provider.name, "cloud");
});

test("rejects unsupported providers and unsafe timeout values", () => {
  assert.throws(() => readProviderEnvironment({ AI_PROVIDER: "unknown" }), /AI_PROVIDER/);
  assert.throws(() => readProviderEnvironment({ AI_TIMEOUT_MS: "20" }), /AI_TIMEOUT_MS/);
});

test("normalizes Ollama tool calls that do not include call IDs", async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  globalThis.fetch = (async (input: string | URL | Request) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({
      message: {
        role: "assistant",
        content: "",
        tool_calls: [{ function: { name: "greet", arguments: { name: "Milad" } } }],
      },
      done_reason: "stop",
    }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const provider = createModelProvider({ AI_PROVIDER: "ollama" });
    const response = await provider.chat({ messages: [{ role: "user", content: "Say hello" }], tools: [] });
    assert.equal(requestedUrl, "http://127.0.0.1:11434/api/chat");
    assert.equal(response.message.tool_calls?.[0]?.id, "ollama-call-1");
    assert.equal(response.message.tool_calls?.[0]?.function.arguments, '{"name":"Milad"}');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("sends cloud chat-completion requests with bearer auth and normalizes tool calls", async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  let capturedAuthorization = "";
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedAuthorization = new Headers(init?.headers).get("authorization") ?? "";
    return new Response(JSON.stringify({
      choices: [{
        finish_reason: "tool_calls",
        message: {
          role: "assistant",
          content: null,
          tool_calls: [{ id: "call_123", type: "function", function: { name: "greet", arguments: JSON.stringify({ name: "Milad" }) } }],
        },
      }],
    }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const provider = createModelProvider({ AI_PROVIDER: "cloud", CLOUD_API_KEY: "secret-test", CLOUD_API_BASE_URL: "https://example.test/v1/", CLOUD_MODEL: "test-model" });
    const response = await provider.chat({ messages: [{ role: "user", content: "hello" }], tools: [] });
    assert.equal(capturedUrl, "https://example.test/v1/chat/completions");
    assert.equal(capturedAuthorization, "Bearer secret-test");
    assert.equal(response.message.tool_calls?.[0]?.id, "call_123");
    assert.equal(response.message.tool_calls?.[0]?.function.name, "greet");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("validates provider base URLs", () => {
  assert.throws(() => readProviderEnvironment({ OLLAMA_BASE_URL: "file:///tmp/model" }), /http or https/);
  assert.throws(() => readProviderEnvironment({ OLLAMA_BASE_URL: "http://user:pass@localhost:11434" }), /credentials/);
  assert.throws(() => readProviderEnvironment({ AI_PROVIDER: "cloud", CLOUD_API_KEY: "x", CLOUD_API_BASE_URL: "https://api.test/v1?token=x" }), /query parameters/);
  assert.equal(readProviderEnvironment({ OLLAMA_BASE_URL: "http://localhost:11434/" }).baseUrl, "http://localhost:11434");
});

test("rejects oversized provider responses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response("x".repeat(2000001), { status: 200 })) as typeof fetch;
  try { await assert.rejects(() => createModelProvider({}).chat({ messages: [{ role: "user", content: "hi" }], tools: [] }), /exceeded.*character limit/); }
  finally { globalThis.fetch = originalFetch; }
});

test("drops malformed and non-object tool arguments", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ message: { content: "", tool_calls: [
    { function: { name: "bad", arguments: "{oops" } },
    { function: { name: "array", arguments: "[1,2]" } },
    { function: { name: "good", arguments: { name: "Mili" } } },
  ] } }), { status: 200 })) as typeof fetch;
  try {
    const response = await createModelProvider({}).chat({ messages: [{ role: "user", content: "hi" }], tools: [] });
    assert.deepEqual(response.message.tool_calls?.map((call) => call.function.name), ["good"]);
  } finally { globalThis.fetch = originalFetch; }
});

test("forwards caller cancellation to the provider HTTP request", async () => {
  const originalFetch = globalThis.fetch;
  let receivedSignal: AbortSignal | null | undefined;
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    receivedSignal = init?.signal;
    return await new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    });
  }) as typeof fetch;
  const controller = new AbortController();
  try {
    const pending = createModelProvider({}).chat({ messages: [{ role: "user", content: "hello" }], tools: [], signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.ok(receivedSignal);
    controller.abort();
    await assert.rejects(() => pending, /cancelled/);
  } finally { globalThis.fetch = originalFetch; }
});
