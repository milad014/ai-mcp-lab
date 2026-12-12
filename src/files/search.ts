import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

const MAX_QUERY_CHARS = 200;
const MAX_RESULTS = 20;
const MAX_FILES_SCANNED = 500;
const MAX_FILE_BYTES = 256_000;
const MAX_TOTAL_BYTES = 10_000_000;
const MAX_DEPTH = 8;
const IGNORED_NAMES = new Set([".git", "node_modules", ".next", "dist", "build", "coverage"]);
const ALLOWED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".md", ".txt", ".yaml", ".yml", ".toml", ".css", ".html", ".sql", ".sh"]);

export interface LocalFileMatch { path: string; line: number; snippet: string; }
export interface LocalSearchResult { matches: LocalFileMatch[]; filesScanned: number; bytesRead: number; truncated: boolean; }

function isWithinRoot(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  return rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`));
}

export async function searchLocalFiles(rootInput: string, query: string, limit = 10): Promise<LocalSearchResult> {
  if (typeof rootInput !== "string" || !rootInput.trim()) throw new Error("LOCAL_FILES_ROOT must be configured to an explicit directory");
  if (typeof query !== "string" || !query.trim() || query.length > MAX_QUERY_CHARS) throw new Error("query must contain 1–200 characters");
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESULTS) throw new Error("limit must be an integer between 1 and 20");

  const requestedRoot = resolve(rootInput);
  const rootInfo = await lstat(requestedRoot);
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) throw new Error("Search root must be a real directory, not a symlink");
  const root = await realpath(requestedRoot);
  const needle = query.toLocaleLowerCase("en-US");
  const matches: LocalFileMatch[] = [];
  let filesScanned = 0;
  let bytesRead = 0;
  let truncated = false;

  async function visit(directory: string, depth: number): Promise<void> {
    if (depth > MAX_DEPTH || matches.length >= limit || filesScanned >= MAX_FILES_SCANNED || bytesRead >= MAX_TOTAL_BYTES) { truncated = true; return; }
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (matches.length >= limit || filesScanned >= MAX_FILES_SCANNED || bytesRead >= MAX_TOTAL_BYTES) { truncated = true; return; }
      if (entry.name.startsWith(".") || IGNORED_NAMES.has(entry.name)) continue;
      const candidate = resolve(directory, entry.name);
      if (!isWithinRoot(root, candidate)) continue;
      // Dirent symlinks are deliberately ignored: never traverse user-controlled links.
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) { await visit(candidate, depth + 1); continue; }
      if (!entry.isFile()) continue;
      const extension = entry.name.includes(".") ? `.${entry.name.split(".").pop()!.toLowerCase()}` : "";
      if (!ALLOWED_EXTENSIONS.has(extension)) continue;
      const info = await lstat(candidate);
      if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_FILE_BYTES || bytesRead + info.size > MAX_TOTAL_BYTES) continue;
      const actual = await realpath(candidate);
      if (!isWithinRoot(root, actual)) continue;
      filesScanned += 1;
      const content = await readFile(actual);
      bytesRead += content.byteLength;
      if (content.includes(0)) continue;
      const lines = content.toString("utf8").split(/\r\n|\r|\n/u);
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? "";
        if (line.toLocaleLowerCase("en-US").includes(needle)) {
          matches.push({ path: relative(root, actual).split(sep).join("/"), line: index + 1, snippet: line.trim().slice(0, 300) });
          if (matches.length >= limit) { truncated = true; return; }
        }
      }
    }
  }

  await visit(root, 0);
  return { matches, filesScanned, bytesRead, truncated };
}
