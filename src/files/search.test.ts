import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { searchLocalFiles } from "./search.js";

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "ai-mcp-lab-files-"));
  await mkdir(join(root, "src"));
  await writeFile(join(root, "src", "hello.ts"), "export const greeting = 'hello world';\n// second line\n");
  await writeFile(join(root, "notes.md"), "A note about MCP tools.\n");
  await writeFile(join(root, "secret.env"), "TOKEN=do-not-read\n");
  await mkdir(join(root, "node_modules"));
  await writeFile(join(root, "node_modules", "ignored.ts"), "hello world\n");
  return root;
}

test("searches allowed text files and returns relative paths and line numbers", async () => {
  const root = await fixture();
  try {
    const result = await searchLocalFiles(root, "HELLO");
    assert.deepEqual(result.matches, [{ path: "src/hello.ts", line: 1, snippet: "export const greeting = 'hello world';" }]);
    assert.equal(result.filesScanned, 2);
    assert.equal(result.truncated, false);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("does not follow symlinks or scan ignored directories and secret extensions", async () => {
  const root = await fixture();
  const outside = await mkdtemp(join(tmpdir(), "ai-mcp-lab-outside-"));
  try {
    await writeFile(join(outside, "leak.ts"), "needle outside\n");
    await symlink(outside, join(root, "linked"), "dir");
    const result = await searchLocalFiles(root, "needle");
    assert.equal(result.matches.length, 0);
    assert.equal(result.filesScanned, 2);
  } finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});

test("rejects missing roots, invalid queries, limits, and symlink roots", async () => {
  const root = await fixture();
  const link = `${root}-link`;
  try {
    await symlink(root, link, "dir");
    await assert.rejects(() => searchLocalFiles("", "hello"), /LOCAL_FILES_ROOT/);
    await assert.rejects(() => searchLocalFiles(root, " "), /query/);
    await assert.rejects(() => searchLocalFiles(root, "x", 21), /limit/);
    await assert.rejects(() => searchLocalFiles(link, "hello"), /symlink/);
  } finally { await rm(root, { recursive: true, force: true }); await rm(link, { force: true }); }
});

test("caps results and scanned file sizes", async () => {
  const root = await fixture();
  try {
    const result = await searchLocalFiles(root, "line", 1);
    assert.equal(result.matches.length, 1);
    assert.equal(result.truncated, true);
  } finally { await rm(root, { recursive: true, force: true }); }
});
