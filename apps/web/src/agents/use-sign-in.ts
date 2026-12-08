import type { Connection } from "@avazal/schema/agents/connections/connection";
import { useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { runKeys } from "@/agents/agents-queries";
import type { ConnectState } from "@/agents/connect-step";
import { useAuthorize } from "@/agents/use-credential-actions";

export function useSignIn(
  state: ConnectState,
  onState: (state: ConnectState) => void
) {
  const queryClient = useQueryClient();
  const authorize = useAuthorize();
  return () => {
    const known = (
      queryClient.getQueryData<readonly Connection[]>(runKeys.credentials()) ??
      []
    ).map(({ id }) => id);
    authorize(state.harness).then(
      (url) => onState({ ...state, failure: null, waiting: { known, url } }),
      (error: unknown) => onState({ ...state, failure: failureMessage(error) })
    );
  };
}
