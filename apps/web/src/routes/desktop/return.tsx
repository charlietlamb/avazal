import { createFileRoute } from "@tanstack/react-router";
import { DesktopReturn } from "@/components/desktop/desktop-handoff";

const optional = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

export const Route = createFileRoute("/desktop/return")({
  head: () => ({ meta: [{ title: "Opening Avazal" }] }),
  validateSearch: (search): { next?: string; error?: string } => ({
    next: optional(search.next)?.startsWith("/")
      ? optional(search.next)
      : undefined,
    error: optional(search.error),
  }),
  ssr: false,
  component: ReturnRoute,
});

function ReturnRoute() {
  const { next, error } = Route.useSearch();
  return <DesktopReturn error={error} next={next} />;
}
