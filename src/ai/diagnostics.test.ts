import test from "node:test";
import assert from "node:assert/strict";
import { diagnoseProvider } from "./diagnostics.js";
import type { ModelProvider } from "./providers.js";
test("returns a useful diagnostic on connection failure", async () => {
  const provider: ModelProvider = { name: "offline", async chat() { throw new Error("connection refused"); } };
  const result = await diagnoseProvider(provider);
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /connection refused/);
});
test("reports successful provider probes", async () => {
  const provider: ModelProvider = { name: "mock", async chat() { return { message: { role: "assistant", content: "ready" } }; } };
  assert.equal((await diagnoseProvider(provider)).ok, true);
});
