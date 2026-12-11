import test from "node:test";
import assert from "node:assert/strict";
import { getPublicRepository, listPublicIssues } from "./public.js";

const originalFetch = globalThis.fetch;

test("fetches and normalizes public repository metadata", async () => {
  let requested = "";
  globalThis.fetch = (async (input: string | URL | Request) => {
    requested = String(input);
    return new Response(JSON.stringify({ full_name: "octo/hello", description: "Demo", default_branch: "main", stargazers_count: 7, forks_count: 2, open_issues_count: 3, html_url: "https://github.com/octo/hello", archived: false }), { status: 200 });
  }) as typeof fetch;
  try {
    const repo = await getPublicRepository("octo", "hello");
    assert.equal(requested, "https://api.github.com/repos/octo/hello");
    assert.equal(repo.stars, 7);
    assert.equal(repo.fullName, "octo/hello");
  } finally { globalThis.fetch = originalFetch; }
});

test("limits issue pagination and excludes pull requests", async () => {
  let requested = "";
  globalThis.fetch = (async (input: string | URL | Request) => {
    requested = String(input);
    return new Response(JSON.stringify([
      { number: 1, title: "Bug", state: "open", user: { login: "octo" }, labels: [{ name: "bug" }] },
      { number: 2, title: "PR", pull_request: {}, state: "open" },
    ]), { status: 200 });
  }) as typeof fetch;
  try {
    const issues = await listPublicIssues("octo", "hello", 5);
    assert.match(requested, /per_page=5/u);
    assert.equal(issues.length, 1);
    assert.deepEqual(issues[0]?.labels, ["bug"]);
  } finally { globalThis.fetch = originalFetch; }
});

test("rejects unsafe repository coordinates and invalid issue limits before network access", async () => {
  let called = false;
  globalThis.fetch = (async () => { called = true; return new Response("{}", { status: 200 }); }) as typeof fetch;
  try {
    await assert.rejects(() => getPublicRepository("../etc", "passwd"), /path segments/);
    await assert.rejects(() => listPublicIssues("octo", "hello", 100), /between 1 and 20/);
    assert.equal(called, false);
  } finally { globalThis.fetch = originalFetch; }
});

test("surfaces GitHub API errors without exposing response bodies wholesale", async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({ message: "Not Found" }), { status: 404 })) as typeof fetch;
  try { await assert.rejects(() => getPublicRepository("octo", "missing"), /HTTP 404: Not Found/); }
  finally { globalThis.fetch = originalFetch; }
});
