import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type {
  CaptainChange,
  fixtureAgents,
} from "@/components/dev/chat/backends/fixture-agents";

const AGENT_SELF_CLAIM_HOOK = "todoSheetAgent";
const CAPTAIN_HOOK = "todoSheetCaptain";

export function useAgentFixtureHooks(
  backend: Pick<ReturnType<typeof fixtureAgents>, "changeCaptain" | "selfClaim">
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
    Reflect.set(globalThis, CAPTAIN_HOOK, (change: CaptainChange) =>
      backend.changeCaptain(change)
    );
    return () => {
      Reflect.deleteProperty(globalThis, AGENT_SELF_CLAIM_HOOK);
      Reflect.deleteProperty(globalThis, CAPTAIN_HOOK);
    };
  }, [backend, queryClient]);
}
