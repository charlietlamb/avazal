import { createFileRoute } from "@tanstack/react-router";
import { NewTriggerPage } from "@/features/triggers/new-trigger-page";
import { triggerEventsOptions } from "@/queries/trigger-queries";

export const Route = createFileRoute("/_app/triggers/new")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(triggerEventsOptions()),
  component: NewTriggerPage,
});
