import {
  type ChatPreferences,
  type ChatPreferencesPatch,
  DEFAULT_CHAT_PREFERENCES,
} from "@avazal/schema/chat-saved";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/chat-keys";
import { showChatFailure } from "@/chat/chat-toasts";
import { useSavedBackend } from "@/chat/saved-backend";
import { preferencesQuery } from "@/chat/saved-queries";

export function useChatPreferences() {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  const query = useQuery(preferencesQuery(backend));
  const save = useMutation({
    mutationFn: backend.setPreferences,
    onMutate: async (patch: ChatPreferencesPatch) => {
      await queryClient.cancelQueries({ queryKey: chatKeys.preferences });
      const before = queryClient.getQueryData<ChatPreferences>(
        chatKeys.preferences
      );
      queryClient.setQueryData<ChatPreferences>(
        chatKeys.preferences,
        (current) => ({
          ...(current ?? DEFAULT_CHAT_PREFERENCES),
          ...patch,
        })
      );
      return before;
    },
    onError: (_error, _patch, before) => {
      queryClient.setQueryData(chatKeys.preferences, before);
      showChatFailure("chat-preferences", "Couldn't save your preferences");
    },
    onSuccess: (saved) => queryClient.setQueryData(chatKeys.preferences, saved),
  });
  return {
    loaded: query.data !== undefined,
    preferences: {
      ...(query.data ?? DEFAULT_CHAT_PREFERENCES),
      threadReplies: true,
      showPreview: true,
    },
    set: (patch: ChatPreferencesPatch) => save.mutate(patch),
  };
}
