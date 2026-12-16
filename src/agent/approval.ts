import { createHash, timingSafeEqual } from "node:crypto";

export interface ToolApprovalRequest {
  toolName: string;
  argumentFingerprint: string;
}

/** Stable fingerprint binds an approval to one exact tool name and argument object. */
export function fingerprintToolCall(toolName: string, args: Record<string, unknown>): string {
  if (!/^[a-z][a-z0-9_]{0,63}$/u.test(toolName)) throw new Error("Invalid tool name for approval fingerprint");
  const canonical = canonicalize(args);
  return createHash("sha256").update(JSON.stringify({ toolName, args: canonical })).digest("hex").slice(0, 16);
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonicalize(item)]));
  }
  return value;
}

/** Exact, one-time, short-lived approval challenge. Never reusable for changed arguments. */
export class OneTimeApproval {
  private readonly issuedAt = Date.now();
  private consumed = false;
  private readonly expected: Buffer;

  constructor(readonly request: ToolApprovalRequest, private readonly ttlMs = 60_000) {
    if (!Number.isInteger(ttlMs) || ttlMs < 1_000 || ttlMs > 300_000) throw new Error("Approval TTL must be between 1000 and 300000ms");
    this.expected = Buffer.from(`APPROVE ${request.argumentFingerprint}`);
  }

  consume(response: string): boolean {
    if (this.consumed || Date.now() - this.issuedAt > this.ttlMs) return false;
    const supplied = Buffer.from(response.trim());
    if (supplied.length !== this.expected.length || !timingSafeEqual(supplied, this.expected)) return false;
    this.consumed = true;
    return true;
  }
}

export function readApprovalRequiredTools(value: string | undefined): Set<string> {
  const names = (value ?? "").split(",").map((name) => name.trim()).filter(Boolean);
  if (names.some((name) => !/^[a-z][a-z0-9_]{0,63}$/u.test(name))) throw new Error("AI_APPROVAL_REQUIRED_TOOLS contains an invalid tool name");
  return new Set(names);
}
