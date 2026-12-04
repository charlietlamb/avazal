import { createFileRoute } from "@tanstack/react-router";
import { TriggersPage } from "@/features/triggers/triggers-page";
import { triggersSearchSchema } from "@/features/triggers/triggers-search";
import {
  runsOptions,
  triggerEventsOptions,
  triggersOptions,
} from "@/queries/trigger-queries";

export const Route = createFileRoute("/_app/triggers/")({
  validateSearch: triggersSearchSchema,
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(triggersOptions()),
      context.queryClient.ensureQueryData(runsOptions()),
      context.queryClient.ensureQueryData(triggerEventsOptions()),
    ]),
  component: TriggersPage,
});
