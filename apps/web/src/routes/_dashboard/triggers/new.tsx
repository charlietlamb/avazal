import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/triggers/new")({
  beforeLoad: () => {
    throw redirect({
      replace: true,
      search: { compose: "new" },
      to: "/triggers",
    });
  },
});
