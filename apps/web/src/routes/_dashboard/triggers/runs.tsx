import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/triggers/runs")({
  beforeLoad: () => {
    throw redirect({ replace: true, to: "/triggers" });
  },
});
