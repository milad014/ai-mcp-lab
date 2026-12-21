import test from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("stdio server starts as a child process and completes an MCP round trip", { timeout: 15_000 }, async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", resolve(projectRoot, "src/index.ts")],
    cwd: projectRoot,
    // Keep diagnostics separate from stdout, which must contain only MCP frames.
    stderr: "pipe",
    // Do not pass the parent process environment wholesale to the child.
    env: { NODE_ENV: "test" },
    maxBufferSize: 1024 * 1024,
  });
  const client = new Client({ name: "stdio-smoke-test", version: "1.0.0" });
  let stderr = "";
  transport.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString("utf8").slice(0, 8_192 - stderr.length);
  });

  try {
    await client.connect(transport);
    assert.ok(transport.pid, "transport should expose the spawned server PID");
    assert.equal(client.getServerVersion()?.name, "ai-mcp-lab");

    const discovered = await client.listTools();
    assert.ok(discovered.tools.some((tool) => tool.name === "analyze_text"));

    const result = await client.callTool({
      name: "analyze_text",
      arguments: { text: "stdio keeps protocol frames on stdout." },
    });
    assert.equal(result.isError, undefined);
    assert.equal((result.structuredContent as { words: number }).words, 6);
  } finally {
    await client.close();
  }

  assert.equal(transport.pid, null, "closing the client should close the child process");
  assert.equal(stderr.includes('"jsonrpc"'), false, "protocol frames must not leak to stderr");
});
