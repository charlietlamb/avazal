import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { SlackRequest } from "@avazal/schema/desktop/slack/slack-request";
import { toast } from "@avazal/ui/components/toast/show-toast";
import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { askSlack, type DesktopCaller } from "@/lib/desktop/ask-slack";

export interface SlackSession {
  readonly call: DesktopCaller;
  readonly workspaceId: ChatWorkspaceId;
}

interface SlackMutation<Vars> {
  readonly failure: { readonly id: string; readonly title: string };
  readonly patch: (vars: Vars) => void;
  readonly request: (vars: Vars) => SlackRequest;
  readonly scope: (vars: Vars) => readonly QueryKey[];
}

export function useSlackMutation<Vars>(
  session: SlackSession,
  { failure, request, ...optimistic }: SlackMutation<Vars>
) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    ...optimisticMutation<Vars>(queryClient, {
      ...optimistic,
      run: (vars) => askSlack(session.call, request(vars)),
    }),
    meta: INLINE_ERRORS,
    onError: (error) =>
      toast.error({
        id: failure.id,
        title: failure.title,
        detail: error instanceof Error ? error.message : "",
      }),
  });
  return mutation.mutate;
}
