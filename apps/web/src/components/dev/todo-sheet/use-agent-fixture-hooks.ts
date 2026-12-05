import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { CaptainChange } from "@/components/dev/chat/backends/fixture-agents";
import type { todoSheetBackend } from "@/components/dev/todo-sheet/todo-sheet-backend";

const AGENT_SELF_CLAIM_HOOK = "todoSheetAgent";
const CAPTAIN_HOOK = "todoSheetCaptain";
const BEFORE_START_HOOK = "todoSheetBeforeStart";

export function useAgentFixtureHooks(
  backend: Pick<
    ReturnType<typeof todoSheetBackend>,
    "changeCaptain" | "selfClaim" | "setBeforeStart"
  >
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
    Reflect.set(globalThis, BEFORE_START_HOOK, backend.setBeforeStart);
    return () => {
      Reflect.deleteProperty(globalThis, BEFORE_START_HOOK);
      Reflect.deleteProperty(globalThis, AGENT_SELF_CLAIM_HOOK);
      Reflect.deleteProperty(globalThis, CAPTAIN_HOOK);
    };
  }, [backend, queryClient]);
}
