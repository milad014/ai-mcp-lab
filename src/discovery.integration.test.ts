import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "./index.js";

test("client discovers a tool schema and invokes the discovered tool by name", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "discovery-learning-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const catalog = await client.listTools();
    const tool = catalog.tools.find((candidate) => candidate.name === "analyze_text");
    assert.ok(tool, "tool should be selected from the server's discovery response");
    assert.equal(tool.inputSchema.type, "object");
    assert.ok("text" in (tool.inputSchema.properties ?? {}), "discovered schema should describe text input");
    assert.deepEqual(tool.inputSchema.required, ["text"]);

    // The invocation uses the discovered name and schema, not a local server registry.
    const argumentsForDiscoveredSchema = { text: "Discover first, invoke second." };
    const result = await client.callTool({
      name: tool.name,
      arguments: argumentsForDiscoveredSchema,
    });

    assert.equal(result.isError, undefined);
    assert.equal((result.structuredContent as { words: number }).words, 4);
  } finally {
    await client.close();
    await server.close();
  }
});

test("client receives an MCP error for a tool name absent from discovery", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "unknown-tool-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    const catalog = await client.listTools();
    assert.equal(catalog.tools.some((tool) => tool.name === "not_a_real_tool"), false);

    const unknownResult = await client.callTool({ name: "not_a_real_tool", arguments: {} });
    assert.equal(unknownResult.isError, true, "unknown tool calls should return an MCP error result");
  } finally {
    await client.close();
    await server.close();
  }
});
