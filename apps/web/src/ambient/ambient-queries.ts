import {
  AMBIENT_STATE_LIMIT,
  type MessageAmbient,
} from "@avazal/schema/ambient/api";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { fetchAmbientState, undoAmbient } from "@/ambient/ambient-api";
import { type PillUndo, withoutLink } from "@/ambient/ambient-pill";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { keyedBatcher } from "@/lib/network/keyed-batch";

const AMBIENT_REFRESH = 30_000;

const stateOf = keyedBatcher(AMBIENT_STATE_LIMIT, fetchAmbientState);

export const ambientKeys = {
  all: ["ambient"] as const,
  message: ({ conversationId, id, source }: MessageRef) =>
    ["ambient", source, conversationId, id] as const,
};

export const messageAmbientQuery = (message: MessageRef) =>
  queryOptions({
    queryKey: ambientKeys.message(message),
    queryFn: (): Promise<MessageAmbient> =>
      stateOf(ambientKeys.message(message).join(":"), message),
    staleTime: AMBIENT_REFRESH,
    refetchInterval: AMBIENT_REFRESH,
    meta: INLINE_ERRORS,
  });

export function useAmbientUndo(message: MessageRef) {
  const queryClient = useQueryClient();
  const { queryKey } = messageAmbientQuery(message);
  const undo = useMutation({
    mutationFn: undoAmbient,
    onMutate: ({ linkId }: PillUndo) =>
      queryClient.setQueryData(
        queryKey,
        (current) => current && withoutLink(current, linkId)
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
  return undo.mutate;
}
