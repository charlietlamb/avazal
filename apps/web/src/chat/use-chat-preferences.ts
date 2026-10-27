import {
  type ChatPreferences,
  type ChatPreferencesPatch,
  DEFAULT_CHAT_PREFERENCES,
} from "@avazal/schema/chat-saved";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { showChatFailure } from "@/chat/chat-toasts";
import { useSavedBackend } from "@/chat/saved-backend";
import { preferencesKey, preferencesQuery } from "@/chat/saved-queries";

export function useChatPreferences() {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  const query = useQuery(preferencesQuery(backend));
  const save = useMutation({
    mutationFn: backend.setPreferences,
    onMutate: async (patch: ChatPreferencesPatch) => {
      await queryClient.cancelQueries({ queryKey: preferencesKey });
      const before = queryClient.getQueryData<ChatPreferences>(preferencesKey);
      queryClient.setQueryData<ChatPreferences>(preferencesKey, (current) => ({
        ...(current ?? DEFAULT_CHAT_PREFERENCES),
        ...patch,
      }));
      return before;
    },
    onError: (_error, _patch, before) => {
      queryClient.setQueryData(preferencesKey, before);
      showChatFailure("chat-preferences", "Couldn't save your preferences");
    },
    onSuccess: (saved) => queryClient.setQueryData(preferencesKey, saved),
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
