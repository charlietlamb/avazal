import type { AiSettings } from "@avazal/schema/mail-ai";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DraftSettingsActions } from "@/drafts/draft-settings-state";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { fetchAiSettings, putAiSettings } from "@/mail/drafts-api";
import type { SettingsQuery } from "@/settings/settings-query";

const aiSettingsQuery = queryOptions({
  queryKey: ["settings", "ai"],
  queryFn: fetchAiSettings,
  meta: INLINE_ERRORS,
});

export function useDraftSettings(): {
  readonly actions: DraftSettingsActions;
  readonly state: SettingsQuery<AiSettings>;
} {
  const queryClient = useQueryClient();
  const query = useQuery(aiSettingsQuery);
  return {
    state: query,
    actions: {
      update: async (settings) => {
        const saved = await putAiSettings(settings);
        queryClient.setQueryData(aiSettingsQuery.queryKey, saved);
        return saved;
      },
    },
  };
}
