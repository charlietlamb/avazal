import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import { lowestLevels } from "@avazal/schema/agents/scope-levels";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { answerConsent } from "@/oauth/oauth-api";
import {
  keptScopes,
  type OAuthRequest,
  requestedAreas,
} from "@/oauth/oauth-request";

interface Approval {
  readonly organizationId: string;
  readonly scopes: readonly AgentScope[];
}

export function useOAuthConsent(
  request: OAuthRequest,
  activeId: string | null,
  selectedId: string
) {
  const areas = requestedAreas(request);
  const approve = useMutation({
    mutationFn: async ({ organizationId, scopes }: Approval) => {
      if (organizationId !== activeId) {
        await unwrap(authClient.organization.setActive({ organizationId }));
      }
      return answerConsent({
        accept: true,
        scope: [...scopes, ...keptScopes(request)].join(" "),
      });
    },
    meta: INLINE_ERRORS,
  });
  const deny = useMutation({
    mutationFn: () => answerConsent({ accept: false }),
    meta: INLINE_ERRORS,
  });
  const form = useAppForm({
    defaultValues: {
      organizationId: selectedId,
      scopes: lowestLevels(areas) as AgentScope[],
    },
    onSubmit: ({ value }) => approve.mutateAsync(value).catch(() => undefined),
  });
  return {
    areas,
    deny: () => deny.mutate(),
    failed: approve.isError || deny.isError,
    form,
    leaving: [approve, deny].some(
      (answer) => answer.isPending || answer.isSuccess
    ),
  };
}
