import type {
  FetchQueryOptions,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { warmQuery } from "@/data/warm-query";
import {
  aiSettingsQuery,
  fullOrganizationQuery,
  mailboxesQuery,
  organizationSettingsQuery,
  schedulingPreferencesQuery,
} from "@/settings/api/settings-queries";

const WARM_MS = 60_000;

export const warmSettings = (queryClient: QueryClient, preload: boolean) => {
  const warm = <T, K extends QueryKey>(
    options: FetchQueryOptions<T, Error, T, K>
  ) => warmQuery(queryClient, { staleTime: WARM_MS, ...options }, preload);
  return Promise.all([
    warm(organizationSettingsQuery),
    warm(fullOrganizationQuery),
    warm(mailboxesQuery),
    warm(schedulingPreferencesQuery),
    warm(aiSettingsQuery),
    warm(workspacesQuery),
  ]);
};
