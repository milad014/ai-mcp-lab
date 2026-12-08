import type { AgentLoopEvent } from "./loop.js";
export class ConsoleAgentLogger {
  log(event: AgentLoopEvent): void {
    console.log(JSON.stringify({ timestamp: new Date().toISOString(), component: "agent", ...event }));
    // Prompts, tool arguments, model payloads, and credentials are intentionally excluded.
  }
}
