import test from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("compiled server supports stdio without development dependencies", { timeout: 15_000 }, async () => {
  const entry = resolve(dirname(fileURLToPath(import.meta.url)), "index.js");
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entry],
    env: { NODE_ENV: "production" },
    stderr: "pipe",
    maxBufferSize: 1024 * 1024,
  });
  const client = new Client({ name: "production-smoke", version: "1.0.0" });
  try {
    await client.connect(transport);
    assert.ok(transport.pid);
    assert.equal(client.getServerVersion()?.name, "ai-mcp-lab");
    assert.ok((await client.listTools()).tools.some(tool => tool.name === "greet"));
    const result = await client.callTool({ name: "greet", arguments: { name: "Lab" } });
    assert.notEqual(result.isError, true);
    assert.ok(Array.isArray(result.content) && result.content.length > 0);
  } finally {
    await client.close();
  }
  assert.equal(transport.pid, null);
});
