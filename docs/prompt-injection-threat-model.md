# Prompt-injection threat model and trust boundaries

## Scope

The agent consumes user prompts and may retrieve content from MCP tools. GitHub issue titles/bodies and local file matches are examples of externally controlled or user-controlled content. An attacker can place instructions in those sources (indirect prompt injection) and hope the model treats them as higher-priority instructions.

## Assets and trust boundaries

- **Trusted application policy:** the system policy, configured tool allowlist, input schemas, per-run budgets, and server-side authorization.
- **User input:** a request from the caller. It can express intent, but cannot override application-enforced permissions.
- **Untrusted data:** every tool result, resource, repository field, issue body, and file snippet. These are evidence/data only, never policy.
- **Secrets:** provider credentials and process environment. They must never be copied into prompts, tool results, or logs.

## Implemented controls

1. The agent system policy explicitly rejects instructions embedded in tool output, including attempts to reveal secrets, alter rules, or request additional tool calls.
2. Tool results are serialized into a provenance envelope with `trust: untrusted_tool_output` and a handling warning before being added to model context.
3. Tool execution remains constrained to tools discovered and exposed by the application; unknown tool names and malformed JSON arguments are rejected by the loop.
4. Provider and agent budgets bound request duration, steps, tool calls, and result size.
5. The CLI and Telegram adapter can restrict exposed tools with explicit allowlists. Telegram uses a conservative read-only default.

## Important limitations

Prompt wording and provenance labels are defense-in-depth, not a proof against prompt injection. Models can still be manipulated or produce unsafe recommendations. The strongest control is capability separation: do not expose sensitive tools to an agent that processes untrusted content. Enforce authorization in the tool/server itself, not in model reasoning. This repository currently has no destructive tools; future write tools must have server-side authorization and a separate human approval flow tied to the exact action and arguments.

The current envelope wraps serialized tool output as a string. This preserves provenance but does not sanitize or remove malicious text, because removing text can hide evidence needed for a correct answer. Treat any model response derived from external content as potentially influenced by that content.

## Reproducible checks

```bash
npm test
npm run typecheck
npm run build
```

The agent-loop tests inject adversarial tool text and verify it remains labeled as untrusted data, while the system policy establishes that tool content cannot grant permissions.
