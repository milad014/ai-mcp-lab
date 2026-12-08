import type { ModelProvider } from "./providers.js";
export interface ProviderDiagnostic { provider: string; ok: boolean; durationMs: number; error?: string; }
export async function diagnoseProvider(provider: ModelProvider): Promise<ProviderDiagnostic> {
  const started = Date.now();
  try {
    await provider.chat({ messages: [{ role: "user", content: "Reply with the single word ready." }], tools: [], temperature: 0 });
    return { provider: provider.name, ok: true, durationMs: Date.now() - started };
  } catch (error) {
    return { provider: provider.name, ok: false, durationMs: Date.now() - started, error: error instanceof Error ? error.message : "Unknown provider error" };
  }
}
