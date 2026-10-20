import type { AiSettings } from "@avazal/schema/mail-ai";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DraftSettingsActions,
  DraftSettingsState,
} from "@/drafts/draft-settings-state";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { fetchAiSettings, putAiSettings } from "@/mail/drafts-api";

const aiSettingsQuery = queryOptions({
  queryKey: ["settings", "ai"],
  queryFn: fetchAiSettings,
  meta: INLINE_ERRORS,
});

const settingsState = (
  settings: AiSettings | undefined,
  error: unknown
): DraftSettingsState => {
  if (settings) {
    return { status: "ready", settings };
  }
  return error ? { status: "error", error } : { status: "loading" };
};

export function useDraftSettings(): {
  readonly actions: DraftSettingsActions;
  readonly state: DraftSettingsState;
} {
  const queryClient = useQueryClient();
  const query = useQuery(aiSettingsQuery);
  return {
    state: settingsState(query.data, query.error),
    actions: {
      retry: () => query.refetch(),
      update: async (settings) => {
        const saved = await putAiSettings(settings);
        queryClient.setQueryData(aiSettingsQuery.queryKey, saved);
        return saved;
      },
    },
  };
}
