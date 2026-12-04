import { createFileRoute } from "@tanstack/react-router";
import { TriggerPage } from "@/features/triggers/trigger-page";
import {
  runsOptions,
  triggerEventsOptions,
  triggerOptions,
} from "@/queries/trigger-queries";

export const Route = createFileRoute("/_app/triggers/$triggerId")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(triggerOptions(params.triggerId)),
      context.queryClient.ensureQueryData(runsOptions(params.triggerId)),
      context.queryClient.ensureQueryData(triggerEventsOptions()),
    ]),
  component: TriggerPage,
});
