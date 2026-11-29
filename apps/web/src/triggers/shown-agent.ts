import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { TriggerAgent } from "@avazal/schema/ambient/triggers/trigger";

export type ShownAgent = HarnessId | "avazal" | null;

export const shownAgent = (
  agent: TriggerAgent | null,
  harnessOf: (agent: TriggerAgent | null) => HarnessId | null
): ShownAgent => (agent?._tag === "Avazal" ? "avazal" : harnessOf(agent));
