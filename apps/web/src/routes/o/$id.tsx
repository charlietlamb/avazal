import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { validateChatSearch } from "@/chat/search/chat-search";
import {
  destinationOf,
  type ObjectDestination,
} from "@/components/shared/object-destination";
import { opensInPlace } from "@/components/shared/shared-access";
import { issueUrl } from "@/components/shared/shared-api";
import { documentLink, runLink } from "@/components/shared/shared-links";
import { SharedPage } from "@/components/shared/shared-page";
import { sharedQuery } from "@/components/shared/shared-queries";
import { queryClient } from "@/query-client";

const NOINDEX = "noindex, nofollow";

const READABLE: ReadonlySet<ObjectDestination["_tag"]> = new Set([
  "Document",
  "Run",
]);

const opensHere = (id: string) =>
  queryClient.fetchQuery(sharedQuery(id)).then(opensInPlace, () => false);

interface ObjectSearch {
  readonly item?: string;
  readonly message?: string;
}

const textOf = (value: unknown) =>
  typeof value === "string" ? value : undefined;

const fullView = async (
  destination: ObjectDestination,
  message: string | undefined
) => {
  switch (destination._tag) {
    case "Home":
      return redirect({ to: "/w", replace: true });
    case "Thread":
      return redirect({
        to: "/w",
        search: { thread: destination.id },
        replace: true,
      });
    case "Event":
      return redirect({
        to: "/w/calendar",
        search: { event: destination.id },
        replace: true,
      });
    case "Document":
      return redirect({ ...documentLink(destination.id), replace: true });
    case "Run":
      return redirect({ ...runLink(destination.id), replace: true });
    case "Issue": {
      const href = await issueUrl(objectUrl(destination.id)).catch(() => null);
      return href === null
        ? redirect({ to: "/w", replace: true })
        : redirect({ href, replace: true });
    }
    default:
      return redirect({
        to: "/w/chat",
        search: validateChatSearch({
          conversation: destination.id,
          message,
        }),
        replace: true,
      });
  }
};

export const Route = createFileRoute("/o/$id")({
  validateSearch: (search: Record<string, unknown>): ObjectSearch => ({
    message: textOf(search.message),
    item: textOf(search.item),
  }),
  ssr: false,
  beforeLoad: async ({ params, search }) => {
    const destination = destinationOf(params.id);
    if (destination._tag === "Shared") {
      return;
    }
    if (READABLE.has(destination._tag) && (await opensHere(params.id))) {
      return;
    }
    throw await fullView(destination, search.message);
  },
  head: () => ({ meta: [{ name: "robots", content: NOINDEX }] }),
  headers: () => ({ "X-Robots-Tag": NOINDEX }),
  component: SharedRoute,
});

function SharedRoute() {
  const { id } = Route.useParams();
  return <SharedPage id={id} />;
}
