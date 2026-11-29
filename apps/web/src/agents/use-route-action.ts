import type { ConnectionAccessKind } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { useQueryClient } from "@tanstack/react-query";
import { runKeys } from "@/agents/agents-queries";
import type { ConnectStep } from "@/agents/connect-step";
import { useAuthorize } from "@/agents/use-credential-actions";

export function useRouteAction(onStep: (step: ConnectStep) => void) {
  const queryClient = useQueryClient();
  const authorize = useAuthorize();
  return (harness: HarnessId, access: ConnectionAccessKind) => {
    if (access !== "oauth") {
      onStep({ _tag: "Route", harness, access });
      return;
    }
    const known = (
      queryClient.getQueryData<readonly Connection[]>(runKeys.credentials()) ??
      []
    ).map(({ id }) => id);
    authorize(harness).then(
      (url) => onStep({ _tag: "Waiting", harness, known, url }),
      (error: Error) => onStep({ _tag: "Failed", reason: error.message })
    );
  };
}
