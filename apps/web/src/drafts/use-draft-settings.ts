import type { AiSettings } from "@avazal/schema/mail/ai";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { DraftSettingsActions } from "@/drafts/draft-settings-state";
import { updateAiSettings } from "@/drafts/update-ai-settings";
import { putAiSettings } from "@/mail/api/drafts-api";
import { aiSettingsQuery } from "@/settings/api/settings-queries";
import type { SettingsQuery } from "@/settings/api/settings-query";

export function useDraftSettings(): {
  readonly actions: DraftSettingsActions;
  readonly state: SettingsQuery<AiSettings>;
} {
  const queryClient = useQueryClient();
  const query = useQuery(aiSettingsQuery);
  return {
    state: query,
    actions: { update: updateAiSettings(queryClient, putAiSettings) },
  };
}
