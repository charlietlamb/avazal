import { createFileRoute, redirect } from "@tanstack/react-router";
import { validateMailSearch } from "@/mail/data/mail-search";

export const Route = createFileRoute("/w/inbox")({
  validateSearch: validateMailSearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/w", search, replace: true });
  },
});
