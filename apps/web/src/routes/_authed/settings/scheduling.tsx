import { createFileRoute } from "@tanstack/react-router";
import { SchedulingSection } from "@/components/settings/scheduling/scheduling-section";
import { queryClient } from "@/lib/query-client";
import {
  mailboxesQuery,
  schedulingPreferencesQuery,
} from "@/settings/settings-queries";

export const Route = createFileRoute("/_authed/settings/scheduling")({
  loader: () =>
    Promise.allSettled([
      queryClient.ensureQueryData(schedulingPreferencesQuery),
      queryClient.ensureQueryData(mailboxesQuery),
    ]),
  component: SchedulingSection,
});
