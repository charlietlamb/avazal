import { desktopOpenUrl } from "@avazal/schema/desktop/bridge";
import { createFileRoute } from "@tanstack/react-router";
import { DesktopReturn } from "@/components/desktop/desktop-return";
import { desktopScheme } from "@/lib/desktop/desktop-scheme";

interface ReturnSearch {
  readonly error?: string;
  readonly next?: string;
}

const optional = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

const openAppNow = ({ error, next }: ReturnSearch) =>
  error === undefined && next !== undefined
    ? [
        {
          children: `window.location.replace(${JSON.stringify(desktopOpenUrl(next, desktopScheme))})`,
        },
      ]
    : [];

export const Route = createFileRoute("/desktop/return")({
  validateSearch: (search): ReturnSearch => ({
    next: optional(search.next)?.startsWith("/")
      ? optional(search.next)
      : undefined,
    error: optional(search.error),
  }),
  head: ({ match }) => ({
    meta: [{ title: "Opening Avazal" }],
    scripts: openAppNow(match.search),
  }),
  component: ReturnRoute,
});

function ReturnRoute() {
  const { next, error } = Route.useSearch();
  return <DesktopReturn error={error} next={next} />;
}
