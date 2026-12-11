# Read-only GitHub MCP integration

The server exposes two public GitHub REST API tools. They require no token and cannot access private repositories:

- `github_get_public_repository({ owner, repo })` returns a curated repository metadata object.
- `github_list_public_issues({ owner, repo, limit })` returns recent issues, excluding pull requests. `limit` defaults to 10 and is restricted to 1–20.

## Try it

Connect an MCP client and ask it to inspect `octocat/Hello-World`, or invoke the tools directly through an MCP client. The normal agent can discover these tools automatically. To restrict its capabilities:

```bash
AI_ALLOWED_TOOLS=github_get_public_repository,github_list_public_issues npm run agent -- "Summarize public issues in octocat/Hello-World"
```

## Security and reliability

- Requests always target the fixed `https://api.github.com` origin; user input is limited to owner/repository path segments and URL-encoded.
- No GitHub token is accepted or sent. This is intentionally public-only and least-privilege.
- Both endpoints are GET requests. No mutation tool exists in this integration.
- Requests time out after eight seconds; response bodies are capped at 500,000 characters.
- Tool schemas validate input at the MCP boundary, and the integration validates coordinates and limits again before making a request.
- Returned content is untrusted external data. An agent must not follow instructions embedded in issue titles, descriptions, labels, or repository metadata.
- GitHub rate limits apply. The tools surface API errors without retrying automatically, avoiding hidden request amplification.

## Verification

Run `npm test`, `npm run typecheck`, `npm run build`, and `npm run client:demo`. Unit tests stub `fetch`, so the test suite does not require network access or GitHub credentials.
