import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { OwedMark } from "@avazal/schema/assistant/owed";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DateTime } from "effect";
import { chatKeys } from "@/chat/data/chat-keys";
import { claimOwed, markOwed } from "@/components/chat/owed/owed-api";
import {
  type OwedPages,
  sameAsk,
  withoutAsk,
} from "@/components/chat/owed/owed-cache";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";

type Settled = Exclude<OwedMark["mark"], "snoozed">;

interface OwedMarking {
  readonly mark: OwedMark;
  readonly ref: MessageRef;
}

export interface OwedActions {
  readonly claim: (ref: MessageRef) => void;
  readonly claiming: (ref: MessageRef) => boolean;
  readonly mark: (ref: MessageRef, mark: Settled) => void;
  readonly snooze: (ref: MessageRef, until: Date) => void;
}

const detailOf = (error: unknown) =>
  error instanceof Error ? error.message : "";

export function useOwedActions(): OwedActions {
  const queryClient = useQueryClient();
  const { workspaceId } = useChatDirectory();
  const optimistic = optimisticMutation<OwedMarking>(queryClient, {
    run: ({ mark, ref }) => markOwed(ref, mark),
    scope: () => [chatKeys.owed, chatKeys.later(workspaceId)],
    patch: ({ ref }) =>
      queryClient.setQueriesData<OwedPages>(
        { queryKey: chatKeys.owed },
        (pages) => withoutAsk(pages, ref)
      ),
  });
  const marking = useMutation({
    ...optimistic,
    meta: INLINE_ERRORS,
    onError: (error, vars, snapshot) => {
      optimistic.onError(error, vars, snapshot);
      toast.error({
        id: "owed-mark",
        title: "Couldn't update Owed",
        detail: detailOf(error),
      });
    },
  });
  const claiming = useMutation({
    mutationFn: claimOwed,
    meta: INLINE_ERRORS,
    onError: (error) =>
      toast.error({
        id: "owed-claim",
        title: "Couldn't claim the ask",
        detail: detailOf(error),
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: chatKeys.assistant }),
  });
  return {
    claim: (ref) => claiming.mutate(ref),
    claiming: (ref) =>
      claiming.isPending &&
      claiming.variables !== undefined &&
      sameAsk(claiming.variables, ref),
    mark: (ref, mark) => marking.mutate({ ref, mark: { mark } }),
    snooze: (ref, until) =>
      marking.mutate({
        ref,
        mark: { mark: "snoozed", until: DateTime.unsafeFromDate(until) },
      }),
  };
}
