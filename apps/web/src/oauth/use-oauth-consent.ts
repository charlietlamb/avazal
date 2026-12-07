import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import { lowestLevels } from "@avazal/schema/agents/scope-levels";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { answerConsent } from "@/oauth/oauth-api";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import {
  keptScopes,
  type OAuthRequest,
  requestedAreas,
} from "@/oauth/oauth-request";

export interface OAuthAnswer {
  readonly outcome: "allowed" | "denied";
  readonly url: string;
}

const answerOf = (
  outcome: OAuthAnswer["outcome"],
  redirect: { readonly url: string } | undefined
): OAuthAnswer | undefined =>
  redirect === undefined ? undefined : { outcome, url: redirect.url };

interface Approval {
  readonly organizationId: string;
  readonly scopes: readonly AgentScope[];
}

export function useOAuthConsent(
  issuer: OAuthIssuer,
  request: OAuthRequest,
  activeId: string | null,
  selectedId: string
) {
  const areas = requestedAreas(request);
  const approve = useMutation({
    mutationFn: async ({ organizationId, scopes }: Approval) => {
      if (organizationId !== activeId) {
        await issuer.setActive(organizationId);
      }
      return answerConsent(issuer, {
        accept: true,
        scope: [...scopes, ...keptScopes(request)].join(" "),
      });
    },
    meta: INLINE_ERRORS,
  });
  const deny = useMutation({
    mutationFn: () => answerConsent(issuer, { accept: false }),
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
    answer: answerOf("allowed", approve.data) ?? answerOf("denied", deny.data),
    areas,
    deny: () => deny.mutate(),
    failed: approve.isError || deny.isError,
    form,
    leaving: [approve, deny].some(
      (answer) => answer.isPending || answer.isSuccess
    ),
  };
}
