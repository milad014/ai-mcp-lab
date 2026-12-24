import test from "node:test";
import assert from "node:assert/strict";
import { authorizeToolCall, createTrustedPrincipal } from "./authorization.js";

test("grants only explicitly named capabilities", () => {
  const principal = createTrustedPrincipal("telegram-chat:12345", "telegram-chat", ["greet", "analyze_text"]);
  assert.equal(authorizeToolCall(principal, "greet").allowed, true);
  assert.equal(authorizeToolCall(principal, "analyze_text").allowed, true);
  assert.equal(authorizeToolCall(principal, "delete_repository").allowed, false);
});

test("rejects malformed principal identities and grants", () => {
  assert.throws(() => createTrustedPrincipal("", "local-cli", ["greet"]), /Principal id/u);
  assert.throws(() => createTrustedPrincipal("valid", "local-cli", ["*"]), /invalid tool grant/u);
  assert.throws(() => createTrustedPrincipal("bad\nidentity", "telegram-chat", ["greet"]), /Principal id/u);
});

test("does not interpret wildcard-like strings as permissions", () => {
  assert.throws(() => createTrustedPrincipal("local-cli", "local-cli", ["repo_*"]), /invalid tool grant/u);
  const principal = createTrustedPrincipal("local-cli", "local-cli", ["repo_read"]);
  assert.equal(authorizeToolCall(principal, "repo_delete").allowed, false);
});
