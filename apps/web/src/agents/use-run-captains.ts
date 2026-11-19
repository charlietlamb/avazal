import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { Captain } from "@avazal/schema/agents/runs/harness";
import { useQuery } from "@tanstack/react-query";
import { type CaptainScope, captainsQuery } from "@/agents/agents-queries";
import type { AgentChoice } from "@/agents/composer/agent-choices";

const NO_CAPTAINS: readonly Captain[] = [];

const scopeOf = (selected: AgentChoice | undefined): CaptainScope | null =>
  selected?.kind !== "device" &&
  selected?.target &&
  HARNESS_INFO[selected.harness].captains
    ? { connectionId: selected.id, targetId: selected.target.id }
    : null;

export function useRunCaptains(selected: AgentChoice | undefined) {
  const scope = scopeOf(selected);
  const query = useQuery(captainsQuery(scope));
  return {
    available: scope !== null,
    list: query.data ?? NO_CAPTAINS,
    place: selected?.target?.label ?? "",
  };
}

export type RunCaptains = ReturnType<typeof useRunCaptains>;
