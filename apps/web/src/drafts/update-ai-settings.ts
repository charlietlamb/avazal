import type { AiSettings } from "@avazal/schema/mail/ai";
import type { QueryClient } from "@tanstack/react-query";
import type { AiSettingsPatch } from "@/drafts/draft-settings-state";
import { aiSettingsQuery } from "@/settings/api/settings-queries";

export const updateAiSettings =
  (
    queryClient: QueryClient,
    put: (settings: AiSettings) => Promise<AiSettings>
  ) =>
  async (patch: AiSettingsPatch) => {
    const current = await queryClient.ensureQueryData(aiSettingsQuery);
    const saved = await put({ ...current, ...patch });
    queryClient.setQueryData(aiSettingsQuery.queryKey, saved);
    return saved;
  };
