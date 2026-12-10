import test from "node:test";
import assert from "node:assert/strict";
import { runAgentLoop, serializeToolResult } from "./loop.js";
import type { ChatMessage, ModelProvider } from "../ai/providers.js";
function scripted(messages: ChatMessage[]): ModelProvider {
  return { name: "scripted", async chat() { const message = messages.shift(); if (!message) throw new Error("No scripted response remains"); return { message }; } };
}
const tools = [{ name: "greet", inputSchema: { type: "object" } }];
test("executes a discovered tool and returns the model final answer", async () => {
  const provider = scripted([
    { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "greet", arguments: '{"name":"Mili"}' } }] },
    { role: "assistant", content: "Hello, Mili!" },
  ]);
  let invoked = false;
  const result = await runAgentLoop({ provider, tools, question: "Greet Mili", callTool: async () => { invoked = true; return { ok: true }; } });
  assert.equal(invoked, true);
  assert.deepEqual(result, { answer: "Hello, Mili!", steps: 2, toolCalls: 1 });
});
test("does not execute unknown tools", async () => {
  const provider = scripted([
    { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "dangerous", arguments: "{}" } }] },
    { role: "assistant", content: "Unavailable." },
  ]);
  let invoked = false;
  await runAgentLoop({ provider, tools, question: "Do it", callTool: async () => { invoked = true; return {}; } });
  assert.equal(invoked, false);
});
test("continues after tool failure and enforces limits", async () => {
  const provider = scripted([
    { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "greet", arguments: "{}" } }] },
    { role: "assistant", content: "Tool failed." },
  ]);
  const result = await runAgentLoop({ provider, tools, question: "try", callTool: async () => { throw new Error("expected"); } });
  assert.equal(result.answer, "Tool failed.");
  assert.equal(serializeToolResult({ text: "x".repeat(200) }, 100).endsWith("[truncated]"), true);
  await assert.rejects(() => runAgentLoop({ provider: scripted([{ role: "assistant", content: "ok" }]), tools, question: "x", callTool: async () => ({}), maxSteps: 31 }), /maxSteps/);
});
test("rejects malformed tool arguments without invoking the tool", async () => {
  const provider = scripted([
    { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "greet", arguments: "not-json" } }] },
    { role: "assistant", content: "Invalid arguments." },
  ]);
  let invoked = false;
  const result = await runAgentLoop({ provider, tools, question: "try", callTool: async () => { invoked = true; return {}; } });
  assert.equal(invoked, false);
  assert.equal(result.answer, "Invalid arguments.");
});

test("enforces a per-run tool-call rate limit before invoking excess tools", async () => {
  const provider = scripted([
    { role: "assistant", content: "", tool_calls: [
      { id: "c1", type: "function", function: { name: "greet", arguments: '{"name":"A"}' } },
      { id: "c2", type: "function", function: { name: "greet", arguments: '{"name":"B"}' } },
    ] },
  ]);
  let calls = 0;
  await assert.rejects(() => runAgentLoop({ provider, tools, question: "two calls", maxToolCalls: 1, callTool: async () => { calls += 1; return {}; } }), /rate limit/);
  assert.equal(calls, 1);
});

test("cancels before making a model request", async () => {
  const controller = new AbortController();
  controller.abort();
  let requested = false;
  const provider: ModelProvider = { name: "never", async chat() { requested = true; return { message: { role: "assistant", content: "no" } }; } };
  await assert.rejects(() => runAgentLoop({ provider, tools, question: "cancel", signal: controller.signal, callTool: async () => ({}) }), /cancelled/);
  assert.equal(requested, false);
});

test("validates the per-run tool-call limit", async () => {
  await assert.rejects(() => runAgentLoop({ provider: scripted([]), tools, question: "x", maxToolCalls: 0, callTool: async () => ({}) }), /maxToolCalls/);
});
