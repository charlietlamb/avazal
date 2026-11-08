import type { QueryClient } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { labelsQuery } from "@/mail/data/mail-queries";
import {
  aiSettingsQuery,
  billingQuery,
  fullOrganizationQuery,
  mailboxesQuery,
  organizationSettingsQuery,
  schedulingPreferencesQuery,
  senderRulesQuery,
  sendingHealthQuery,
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
    queryClient.prefetchQuery({ ...senderRulesQuery, staleTime: WARM_MS }),
    queryClient.prefetchQuery({ ...sendingHealthQuery, staleTime: WARM_MS }),
    queryClient.prefetchQuery({ ...billingQuery, staleTime: WARM_MS }),
    queryClient.prefetchQuery({
      ...schedulingPreferencesQuery,
      staleTime: WARM_MS,
    }),
    queryClient.prefetchQuery({ ...aiSettingsQuery, staleTime: WARM_MS }),
    queryClient.prefetchQuery(labelsQuery()),
    queryClient.prefetchQuery(workspacesQuery),
  ]);
