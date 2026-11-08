import { createFileRoute, redirect } from "@tanstack/react-router";
import { validateMailSearch } from "@/mail/data/mail-search";

export const Route = createFileRoute("/_authed/inbox")({
  validateSearch: validateMailSearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/", search, replace: true });
  },
});
