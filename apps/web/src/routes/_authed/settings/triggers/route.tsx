import { createFileRoute } from "@tanstack/react-router";
import { TriggersGate } from "@/components/triggers/triggers-gate";

export const Route = createFileRoute("/_authed/settings/triggers")({
  component: TriggersGate,
});
