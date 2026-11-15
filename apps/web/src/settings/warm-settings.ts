import type { QueryClient } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/data/chat-queries";
import {
  aiSettingsQuery,
  billingQuery,
  fullOrganizationQuery,
  mailboxesQuery,
  organizationSettingsQuery,
  schedulingPreferencesQuery,
} from "@/settings/api/settings-queries";

const WARM_MS = 60_000;

export const warmSettings = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.prefetchQuery({
      ...organizationSettingsQuery,
      staleTime: WARM_MS,
    }),
    queryClient.prefetchQuery({ ...fullOrganizationQuery, staleTime: WARM_MS }),
    queryClient.prefetchQuery({ ...mailboxesQuery, staleTime: WARM_MS }),
    queryClient.prefetchQuery({ ...billingQuery, staleTime: WARM_MS }),
    queryClient.prefetchQuery({
      ...schedulingPreferencesQuery,
      staleTime: WARM_MS,
    }),
    queryClient.prefetchQuery({ ...aiSettingsQuery, staleTime: WARM_MS }),
    queryClient.prefetchQuery(workspacesQuery),
  ]);
