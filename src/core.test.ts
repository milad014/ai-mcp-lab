import test from "node:test";
import assert from "node:assert/strict";
import { analyzeText, buildReviewPrompt } from "./core.js";

test("analyzeText handles empty input", () => {
  assert.deepEqual(analyzeText(""), {
    characters: 0,
    charactersWithoutWhitespace: 0,
    words: 0,
    lines: 0,
    readingTimeMinutes: 0,
  });
});

test("analyzeText counts words, whitespace, and Windows lines", () => {
  assert.deepEqual(analyzeText(" hello  MCP\r\nworld "), {
    characters: 19,
    charactersWithoutWhitespace: 13,
    words: 3,
    lines: 2,
    readingTimeMinutes: 1,
  });
});

test("buildReviewPrompt includes language and code", () => {
  const prompt = buildReviewPrompt("const answer = 42;", "typescript");
  assert.match(prompt, /typescript/);
  assert.match(prompt, /const answer = 42;/);
  assert.match(prompt, /security risks/);
});
