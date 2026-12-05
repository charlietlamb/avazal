import {
  type ChatPreferences,
  type ChatPreferencesPatch,
  DEFAULT_CHAT_PREFERENCES,
} from "@avazal/schema/chat/messages/saved";
import { toast } from "@avazal/ui/components/toast/show-toast";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";
import { chatKeys } from "@/chat/data/chat-keys";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { preferencesQuery } from "@/chat/saved/saved-queries";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const preferencesMutation = (
  queryClient: QueryClient,
  run: (patch: ChatPreferencesPatch) => Promise<ChatPreferences>
) => ({
  ...optimisticMutation<ChatPreferencesPatch, ChatPreferences>(queryClient, {
    run,
    scope: () => [chatKeys.preferences],
    patch: (patch) =>
      queryClient.setQueryData<ChatPreferences>(
        chatKeys.preferences,
        (current) => ({ ...(current ?? DEFAULT_CHAT_PREFERENCES), ...patch })
      ),
    settle: () => Promise.resolve(),
  }),
  onSuccess: (saved: ChatPreferences) =>
    queryClient.setQueryData(chatKeys.preferences, saved),
});

export function useChatPreferences() {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  const query = useQuery(preferencesQuery(backend));
  const optimistic = preferencesMutation(queryClient, backend.setPreferences);
  const save = useMutation({
    ...optimistic,
    meta: INLINE_ERRORS,
    onError: (error, patch, snapshot) => {
      optimistic.onError(error, patch, snapshot);
      toast.error({
        id: "chat-preferences",
        title: "Couldn't save your preferences",
      });
    },
  });
  const preferences = useMemo(
    () => ({
      ...(query.data ?? DEFAULT_CHAT_PREFERENCES),
      threadReplies: true,
      showPreview: true,
    }),
    [query.data]
  );
  return {
    loaded: query.data !== undefined,
    preferences,
    set: (patch: ChatPreferencesPatch) => save.mutate(patch),
  };
}
