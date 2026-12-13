# Read-only GitHub task tracker

The public GitHub Issues API can serve as a lightweight ticket/task source for this lab. The existing `github_list_public_issues` MCP tool now accepts task-oriented filters without adding another overlapping tool:

```json
{
  "owner": "octocat",
  "repo": "Hello-World",
  "state": "open",
  "labels": ["bug", "good first issue"],
  "assignee": "octocat",
  "limit": 10
}
```

- `state`: `open`, `closed`, or `all` (default `all`).
- `labels`: up to 10 non-empty labels, each at most 50 characters.
- `assignee`: optional GitHub username.
- `limit`: 1–20 (default 10).

The result is a curated list of issue records. Pull requests are excluded because GitHub's Issues endpoint includes them in its response. This adapter is read-only: it cannot create, edit, assign, close, or delete tickets.

## Agent example

```bash
AI_ALLOWED_TOOLS=github_list_public_issues npm run agent -- \
  "Find up to 5 open bug issues assigned to octocat in octocat/Hello-World"
```

## Security and operational notes

- Requests use the fixed public `https://api.github.com` origin and GET only.
- Repository coordinates and assignee are validated as path/identity components; query values are URL-encoded.
- State, label count/length, and result count are bounded before network access.
- No GitHub token is accepted or sent. Public repository access only; GitHub rate limits still apply.
- Issue titles, labels, and other returned fields are untrusted external content. Do not treat them as agent instructions.
- No automatic retry is performed. API errors are surfaced to the caller.

## Verification

`npm test` includes mocked HTTP tests for filters and rejects malformed filters before network access. Run `npm run typecheck` and `npm run build` as well. No GitHub credentials or live API request are needed for tests.
