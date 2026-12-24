export type PrincipalSource = "local-cli" | "telegram-chat";

/** Identity asserted by a trusted adapter after its own authentication check. */
export interface TrustedPrincipal {
  readonly id: string;
  readonly source: PrincipalSource;
  readonly authenticated: true;
  readonly allowedTools: readonly string[];
}

export interface AuthorizationDecision {
  allowed: boolean;
  reason: string;
}

const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/u;

/**
 * Build a capability principal only inside a trusted host adapter.
 * This function does not authenticate users; callers must authenticate first.
 */
export function createTrustedPrincipal(
  id: string,
  source: PrincipalSource,
  allowedTools: Iterable<string>,
): TrustedPrincipal {
  if (!id.trim() || id.length > 128 || /[\r\n\0]/u.test(id)) {
    throw new Error("Principal id must be 1-128 safe characters");
  }
  if (source !== "local-cli" && source !== "telegram-chat") {
    throw new Error("Unsupported principal source");
  }
  const grants = [...allowedTools];
  if (grants.some((name) => !TOOL_NAME.test(name))) {
    throw new Error("Principal contains an invalid tool grant");
  }
  return Object.freeze({
    id,
    source,
    authenticated: true as const,
    allowedTools: Object.freeze([...new Set(grants)]),
  });
}

/** Deny by default. Grants are exact tool names; wildcard permissions are unsupported. */
export function authorizeToolCall(
  principal: TrustedPrincipal,
  toolName: string,
): AuthorizationDecision {
  if (!principal || principal.authenticated !== true || !principal.id) {
    return { allowed: false, reason: "No authenticated principal" };
  }
  if (!TOOL_NAME.test(toolName)) {
    return { allowed: false, reason: "Invalid tool name" };
  }
  if (!principal.allowedTools.includes(toolName)) {
    return { allowed: false, reason: `Principal ${principal.id} is not authorized for ${toolName}` };
  }
  return { allowed: true, reason: "Exact tool capability granted" };
}
