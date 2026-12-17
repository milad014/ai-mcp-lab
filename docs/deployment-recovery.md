# Deployment and recovery (Linux + systemd)

This guide deploys the **Telegram assistant** as a long-running, unprivileged systemd service. The MCP server itself uses stdio and is intentionally launched as a child process by an MCP host/client; do not run `npm start` as a permanently listening daemon. There is no HTTP listener or built-in HTTP health endpoint.

## 1. Runtime prerequisites

- Linux with systemd and Node.js 20+ (use a currently supported Node.js LTS release).
- Git and npm for deployment; outbound HTTPS access to Telegram and the selected model provider.
- Ollama reachable at its configured URL if using the local provider. A remote Ollama host is a separate service and needs its own network/authentication controls.
- A dedicated non-login service account. Do not run the assistant as root.

The Telegram adapter has a conservative read-only MCP tool allowlist by default. Keep it that way in unattended deployments. Do not add shell, filesystem-write, repository-write, or other mutating tools to `TELEGRAM_ALLOWED_TOOLS`.

## 2. Install an application release

Example paths below use `/opt/ai-mcp-lab`. Adapt them consistently if your deployment layout differs.

```bash
sudo useradd --system --home-dir /opt/ai-mcp-lab --shell /usr/sbin/nologin ai-mcp-lab
sudo install -d -o root -g ai-mcp-lab -m 0750 /opt/ai-mcp-lab
sudo install -d -o root -g root -m 0750 /etc/ai-mcp-lab
sudo git clone https://github.com/milad014/ai-mcp-lab.git /opt/ai-mcp-lab
sudo chown -R root:ai-mcp-lab /opt/ai-mcp-lab
cd /opt/ai-mcp-lab
sudo npm ci
sudo npm run typecheck
sudo npm test
sudo npm run build
```

Keep application code owned by root and readable by the service group. The service must not be able to modify its own executable code. For subsequent releases, fetch and check out a reviewed commit, then repeat `npm ci`, verification, and build before restarting the service. Avoid deploying directly from an unreviewed working tree.

## 3. Configure secrets and provider

Create `/etc/ai-mcp-lab/telegram.env` with an editor. Do not put credentials in Git, command-line arguments, shell history, screenshots, or Telegram messages.

```dotenv
TELEGRAM_BOT_TOKEN=replace-with-real-bot-token
TELEGRAM_ALLOWED_CHAT_IDS=replace-with-numeric-private-chat-id
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen2.5:1.5b
AI_TIMEOUT_MS=120000
AI_MAX_STEPS=6
AI_MAX_TOOL_CALLS=8
TELEGRAM_POLL_SECONDS=20
# Keep the adapter's safe read-only defaults unless a reviewed change requires otherwise.
```

For cloud inference, set `AI_PROVIDER=cloud`, `CLOUD_API_BASE_URL`, `CLOUD_MODEL`, and `CLOUD_API_KEY`; remove unused Ollama settings if desired. Requests and tool results will be sent to that provider. Provider choice is explicit; there is no automatic cloud fallback.

Set strict ownership and permissions:

```bash
sudo chown root:ai-mcp-lab /etc/ai-mcp-lab/telegram.env
sudo chmod 0640 /etc/ai-mcp-lab/telegram.env
```

The service account can read the file through its group but cannot edit it. Restrict membership in the `ai-mcp-lab` group and access to root. Never commit the environment file.

## 4. Install and start the systemd unit

```bash
sudo install -o root -g root -m 0644 \
  deploy/systemd/ai-mcp-lab-telegram.service.example \
  /etc/systemd/system/ai-mcp-lab-telegram.service
sudo systemctl daemon-reload
sudo systemd-analyze verify /etc/systemd/system/ai-mcp-lab-telegram.service
sudo systemctl enable --now ai-mcp-lab-telegram.service
```

Inspect status and logs:

```bash
sudo systemctl status ai-mcp-lab-telegram.service
sudo journalctl -u ai-mcp-lab-telegram.service -n 100 --no-pager
sudo journalctl -u ai-mcp-lab-telegram.service -f
```

A successful `active (running)` status means the polling process is alive; it is not an end-to-end model or Telegram health guarantee. To diagnose provider connectivity interactively, run `npm run agent:check` from the release directory with a separately secured environment. Do not expose diagnostic output containing endpoint details to public logs.

## 5. Routine operations

```bash
sudo systemctl restart ai-mcp-lab-telegram.service
sudo systemctl stop ai-mcp-lab-telegram.service
sudo systemctl start ai-mcp-lab-telegram.service
```

The process handles SIGTERM and closes its MCP client during shutdown. systemd waits up to 30 seconds before its final stop action. Repeated failures are restarted after five seconds; investigate logs rather than allowing a crash loop to continue unnoticed.

## 6. Upgrade and rollback

Before upgrading, record the deployed commit (`git rev-parse HEAD`) and retain the previous known-good release. Build and test a candidate before restarting. A simple single-directory deployment can use a reviewed Git commit:

```bash
cd /opt/ai-mcp-lab
sudo git fetch origin
sudo git checkout <reviewed-commit>
sudo npm ci
sudo npm run typecheck
sudo npm test
sudo npm run build
sudo systemctl restart ai-mcp-lab-telegram.service
sudo systemctl is-active --quiet ai-mcp-lab-telegram.service
```

If verification or startup fails, stop the service, check the journal, restore the previous reviewed commit, reinstall dependencies, rebuild, and start again. For higher availability, use versioned release directories and atomically switch a deployment symlink; do not overwrite a running release in place.

## 7. State, backups, and recovery

The current Telegram adapter keeps its polling offset and conversation context in memory. It does **not** persist user conversations, approvals, or application state to disk. There is therefore no application database to back up in this version. A process restart loses in-memory context and resets the update offset; Telegram may deliver some recent updates again. Do not assume exactly-once message processing.

Back up operational configuration securely (especially the bot token) using your organization's encrypted secret-backup process. Do not put secrets in ordinary source backups. Keep a copy of the exact deployed commit and dependency lockfile (`package-lock.json`) for reproducible recovery. Test restoration of the secret file and deployment procedure periodically.

## 8. Security and limitations

- The unit uses a dedicated unprivileged account, read-only application files, a private temporary directory, and systemd filesystem/kernel hardening. These controls are defense in depth, not a container or complete sandbox.
- `ProtectHome=true` prevents access to user home directories. If you intentionally enable local-file search in another deployment mode, review the unit sandbox and use a narrowly scoped explicit root; do not casually weaken the Telegram service.
- The service requires outbound network access to Telegram and the selected provider. Restrict egress at the host/network layer where practical.
- The configured Telegram chat allowlist is the authorization boundary. A group chat ID authorizes every participant able to post there; prefer a private chat for sensitive use.
- The approval gate in this project is interactive CLI-only. It is not a Telegram approval workflow and must not be treated as authorization for unattended write operations.
- There is no persistent audit store, distributed rate limiter, built-in liveness endpoint, or exactly-once update processing yet.
- Do not expose the stdio MCP server directly as a network service. If adding Streamable HTTP later, implement authentication, authorization, origin validation, and transport-specific threat controls first.

## Recovery checklist

1. Stop the service and inspect `journalctl` for the first failure.
2. Verify the deployed commit, Node.js version, permissions, and presence (not contents) of the environment file.
3. Check Telegram reachability and selected provider availability without printing tokens.
4. Restore the previous reviewed release if the new build is faulty.
5. Restore the environment file from encrypted backup if missing, then reapply owner/mode.
6. Start the service and verify `systemctl is-active`; send a controlled test message from an authorized chat.
7. Record the incident and rotate the bot token if it may have been exposed.
