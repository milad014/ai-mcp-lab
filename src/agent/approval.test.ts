import test from "node:test";
import assert from "node:assert/strict";
import { fingerprintToolCall, OneTimeApproval, readApprovalRequiredTools } from "./approval.js";

test("fingerprints are stable across object key ordering and change with arguments", () => {
  assert.equal(fingerprintToolCall("repo_update", { b: 2, a: 1 }), fingerprintToolCall("repo_update", { a: 1, b: 2 }));
  assert.notEqual(fingerprintToolCall("repo_update", { a: 1 }), fingerprintToolCall("repo_update", { a: 2 }));
  assert.notEqual(fingerprintToolCall("repo_update", { a: 1 }), fingerprintToolCall("repo_delete", { a: 1 }));
});

test("approval is exact, one-time and bound to the displayed fingerprint", () => {
  const request = { toolName: "repo_update", argumentFingerprint: "a1b2c3d4e5f60708" };
  const approval = new OneTimeApproval(request);
  assert.equal(approval.consume("APPROVE wrong"), false);
  assert.equal(approval.consume("APPROVE a1b2c3d4e5f60708"), true);
  assert.equal(approval.consume("APPROVE a1b2c3d4e5f60708"), false);
});

test("validates configured approval tool names", () => {
  assert.deepEqual([...readApprovalRequiredTools("repo_update, repo_delete")], ["repo_update", "repo_delete"]);
  assert.throws(() => readApprovalRequiredTools("repo-update"), /invalid tool name/u);
});
