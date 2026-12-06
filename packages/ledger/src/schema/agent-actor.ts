const AGENT_KINDS: ReadonlySet<string> = new Set(["agent", "bot", "app"]);

export const isAgentActor = (actor: string | undefined) =>
  AGENT_KINDS.has(actor?.split(":")[1] ?? "");
