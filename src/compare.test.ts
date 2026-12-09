import test from "node:test";
import assert from "node:assert/strict";
import { callDirectTool } from "./compare.js";

test("direct dispatcher mirrors the MCP analyze_text contract", async () => {
  assert.deepEqual(await callDirectTool("analyze_text", { text: "one two" }), {
    characters: 7, charactersWithoutWhitespace: 6, words: 2, lines: 1, readingTimeMinutes: 1,
  });
});

test("direct dispatcher validates arguments and rejects tools outside its explicit allowlist", async () => {
  await assert.rejects(() => callDirectTool("analyze_text", { text: "x".repeat(50_001) }), /50,000/);
  await assert.rejects(() => callDirectTool("greet", { name: " " }), /1–80/);
  await assert.rejects(() => callDirectTool("delete_everything", {}), /does not implement/);
});
