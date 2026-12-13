const API_ROOT = "https://api.github.com";
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_BODY_CHARS = 500_000;

export interface PublicRepository {
  fullName: string;
  description: string | null;
  defaultBranch: string;
  stars: number;
  forks: number;
  openIssues: number;
  htmlUrl: string;
  archived: boolean;
}

export interface IssueQuery {
  limit?: number;
  state?: "open" | "closed" | "all";
  labels?: string[];
  assignee?: string;
}

export interface PublicIssue {
  number: number;
  title: string;
  state: string;
  author: string | null;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  labels: string[];
}

function validateCoordinates(owner: string, repo: string): void {
  const validOwner = owner.length <= 39 && /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/u.test(owner);
  const validRepo = repo.length <= 100 && /^[A-Za-z0-9](?:[A-Za-z0-9_.-]*[A-Za-z0-9])?$/u.test(repo) && !repo.includes("..") && !repo.includes("--");
  if (!validOwner || !validRepo) {
    throw new Error("owner and repo must be valid GitHub path segments");
  }
}

async function githubGet(path: string, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  if (signal?.aborted) throw new Error("GitHub request cancelled");
  signal?.addEventListener("abort", onAbort, { once: true });
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_ROOT}${path}`, {
      method: "GET",
      headers: { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
      signal: controller.signal,
    });
    const body = await response.text();
    if (body.length > MAX_BODY_CHARS) throw new Error("GitHub response exceeded the size limit");
    let data: unknown;
    try { data = body ? JSON.parse(body) : null; } catch { throw new Error("GitHub returned invalid JSON"); }
    if (!response.ok) {
      const message = data && typeof data === "object" && "message" in data && typeof data.message === "string" ? data.message : "Request failed";
      throw new Error(`GitHub API HTTP ${response.status}: ${message.slice(0, 160)}`);
    }
    return data;
  } catch (error) {
    if (signal?.aborted) throw new Error("GitHub request cancelled");
    if (error instanceof Error && error.name === "AbortError") throw new Error("GitHub request timed out");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function getPublicRepository(owner: string, repo: string): Promise<PublicRepository> {
  validateCoordinates(owner, repo);
  const value = await githubGet(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
  if (!value || typeof value !== "object") throw new Error("GitHub returned an invalid repository object");
  const data = value as Record<string, unknown>;
  return {
    fullName: String(data.full_name ?? `${owner}/${repo}`),
    description: typeof data.description === "string" ? data.description.slice(0, 1000) : null,
    defaultBranch: String(data.default_branch ?? ""),
    stars: Number(data.stargazers_count ?? 0),
    forks: Number(data.forks_count ?? 0),
    openIssues: Number(data.open_issues_count ?? 0),
    htmlUrl: String(data.html_url ?? ""),
    archived: data.archived === true,
  };
}

export async function listPublicIssues(owner: string, repo: string, query: number | IssueQuery = 10): Promise<PublicIssue[]> {
  validateCoordinates(owner, repo);
  const options: IssueQuery = typeof query === "number" ? { limit: query } : query;
  const limit = options.limit ?? 10;
  const state = options.state ?? "all";
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new Error("limit must be an integer between 1 and 20");
  if (!["open", "closed", "all"].includes(state)) throw new Error("state must be open, closed, or all");
  const labels = options.labels ?? [];
  if (labels.length > 10 || labels.some((label) => typeof label !== "string" || label.trim().length === 0 || label.length > 50)) {
    throw new Error("labels must contain at most 10 non-empty values of at most 50 characters each");
  }
  const assignee = options.assignee?.trim();
  if (assignee && (assignee.length > 39 || !/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/u.test(assignee))) {
    throw new Error("assignee must be a valid GitHub username");
  }
  const params = new URLSearchParams({ state, per_page: String(limit), sort: "updated", direction: "desc" });
  if (labels.length) params.set("labels", labels.map((label) => label.trim()).join(","));
  if (assignee) params.set("assignee", assignee);
  const value = await githubGet(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?${params.toString()}`);
  if (!Array.isArray(value)) throw new Error("GitHub returned an invalid issues list");
  return value.slice(0, limit).flatMap((item): PublicIssue[] => {
    if (!item || typeof item !== "object") return [];
    const issue = item as Record<string, unknown>;
    // GitHub's issues endpoint also includes pull requests; this tool is issue-only.
    if ("pull_request" in issue) return [];
    const user = issue.user && typeof issue.user === "object" ? issue.user as Record<string, unknown> : undefined;
    const labels = Array.isArray(issue.labels) ? issue.labels.flatMap((label) => label && typeof label === "object" && typeof (label as Record<string, unknown>).name === "string" ? [(label as Record<string, unknown>).name as string] : []) : [];
    return [{
      number: Number(issue.number),
      title: String(issue.title ?? "").slice(0, 300),
      state: String(issue.state ?? "unknown"),
      author: typeof user?.login === "string" ? user.login : null,
      createdAt: String(issue.created_at ?? ""),
      updatedAt: String(issue.updated_at ?? ""),
      htmlUrl: String(issue.html_url ?? ""),
      labels: labels.slice(0, 20),
    }];
  });
}
