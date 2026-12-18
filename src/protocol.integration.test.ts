import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "./index.js";

test("MCP handshake negotiates capabilities and exposes tools, resources, and prompts", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "protocol-conformance-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    assert.equal(client.getServerVersion()?.name, "ai-mcp-lab");
    const capabilities = client.getServerCapabilities();
    assert.ok(capabilities?.tools, "server should advertise tools capability");
    assert.ok(capabilities?.resources, "server should advertise resources capability");
    assert.ok(capabilities?.prompts, "server should advertise prompts capability");

    const [tools, resources, prompts] = await Promise.all([
      client.listTools(), client.listResources(), client.listPrompts(),
    ]);
    assert.ok(tools.tools.some((tool) => tool.name === "analyze_text"));
    assert.ok(resources.resources.some((resource) => resource.uri === "lab://learning/mcp-basics"));
    assert.ok(prompts.prompts.some((prompt) => prompt.name === "review_code"));

    const result = await client.callTool({ name: "analyze_text", arguments: { text: "MCP connects hosts, clients, and servers." } });
    assert.equal(result.isError, undefined);
    assert.equal((result.structuredContent as { words: number }).words, 6);

    const resource = await client.readResource({ uri: "lab://learning/mcp-basics" });
    const resourceText = resource.contents.find((item): item is typeof item & { text: string } => "text" in item);
    assert.match(resourceText?.text ?? "", /Host.*Client.*Server/s);

    const prompt = await client.getPrompt({ name: "review_code", arguments: { code: "const answer = 42;", language: "typescript" } });
    assert.equal(prompt.messages.length, 1);
    assert.match(prompt.messages[0]?.content.type === "text" ? prompt.messages[0].content.text : "", /Review the following typescript code/);
  } finally {
    await client.close();
    await server.close();
  }
});

test("MCP server rejects invalid tool arguments at the protocol boundary", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "protocol-validation-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    const invalid = await client.callTool({ name: "analyze_text", arguments: { text: 42 } });
    assert.equal(invalid.isError, true, "invalid input should be returned as an MCP tool error");
  } finally {
    await client.close();
    await server.close();
  }
});
