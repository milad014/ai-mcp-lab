# MCP Core Concepts

MCP (Model Context Protocol) connects AI applications to external capabilities and context through a standardized interface.

## Building blocks

- **Host:** the AI application the user interacts with.
- **Client:** the protocol client managed by the host; it communicates with one MCP server.
- **Server:** a process or service exposing capabilities.
- **Tools:** model-invoked actions, such as searching tickets or calculating a result.
- **Resources:** read-oriented context exposed through URIs.
- **Prompts:** reusable prompt templates for common workflows.

## Typical flow

1. The host connects to an MCP server through an MCP client.
2. Client and server negotiate capabilities.
3. The client discovers tools, resources, and prompts.
4. The model may request a tool call.
5. The host asks the client to invoke the tool.
6. The server validates input, performs the operation, and returns content.

## Transports

- **stdio:** useful when the host launches a local server as a subprocess.
- **Streamable HTTP:** useful for remote server deployments.

Never write application logs to stdout when stdout carries the stdio protocol.
