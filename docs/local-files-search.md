# Local files search MCP tool

The server exposes `search_local_files({ query, limit })`. It searches literal, case-insensitive text under `LOCAL_FILES_ROOT` and returns relative paths, line numbers, and short snippets. It never writes files.

## Configure an explicit root

```bash
LOCAL_FILES_ROOT=/home/me/project npm run dev
```

The tool is disabled when the variable is missing. Do not point it at `/`, a home directory containing unrelated data, credential stores, or a broad shared mount. Prefer a dedicated project directory. Keep `.env` and other secret-bearing files outside the selected root.

## Boundaries

- Root must exist and be a real directory, not a symlink.
- Directory symlinks are skipped; each candidate is checked against the canonical root before reading.
- Hidden entries, `.git`, `node_modules`, build outputs, and non-allowlisted extensions are skipped.
- Only common source/document text extensions are searched; binary files are skipped.
- At most 500 files, 256 KB per file, 10 MB total read, depth 8, 20 results, and 200 query characters.
- Results contain at most 300 characters per matching line and use paths relative to the configured root.
- This is a local-process capability: anyone able to invoke this MCP server can search the configured directory. Use OS-level account permissions and a narrowly scoped root; do not expose this stdio server to untrusted clients.

## Verification

Run `npm test`, `npm run typecheck`, and `npm run build`. Tests create temporary directories and verify case-insensitive matching, line numbers, ignored files, symlink handling, root validation, and result bounds without touching user files.
