import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { fixtureAgents } from "@/components/dev/chat/backends/fixture-agents";

const AGENT_SELF_CLAIM_HOOK = "todoSheetAgent";

export function useAgentSelfClaim(
  backend: Pick<ReturnType<typeof fixtureAgents>, "selfClaim">
) {
  const queryClient = useQueryClient();
  useEffect(() => {
    Reflect.set(
      globalThis,
      AGENT_SELF_CLAIM_HOOK,
      (itemId: string, claim: "me" | null) => {
        backend.selfClaim(itemId, claim);
        queryClient.invalidateQueries().catch(() => undefined);
      }
    );
    return () => {
      Reflect.deleteProperty(globalThis, AGENT_SELF_CLAIM_HOOK);
    };
  }, [backend, queryClient]);
}
