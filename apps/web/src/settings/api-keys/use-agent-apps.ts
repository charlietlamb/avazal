import type { AgentAppId } from "@avazal/schema/agents/agent-apps";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { disconnectAgentApp } from "@/settings/api/agent-apps-api";
import { agentAppsQuery } from "@/settings/api/settings-queries";

export function useAgentApps() {
  const queryClient = useQueryClient();
  const query = useQuery(agentAppsQuery);
  const disconnect = useMutation({
    mutationFn: disconnectAgentApp,
    meta: INLINE_ERRORS,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentAppsQuery.queryKey }),
  });
  return {
    query,
    disconnect: (appId: AgentAppId) => disconnect.mutateAsync(appId),
  };
}
