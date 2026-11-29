import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { validateAgentsSearch } from "@/agents/agents-search";
import { validateChatSearch } from "@/chat/search/chat-search";
import {
  destinationOf,
  type ObjectDestination,
} from "@/components/shared/object-destination";
import { retryHeldEdit } from "@/components/shared/pending-edit";
import { issueUrl } from "@/components/shared/shared-api";
import { SharedPage } from "@/components/shared/shared-page";
import { validateFilesSearch } from "@/documents/files/files-search";

const NOINDEX = "noindex, nofollow";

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
      return redirect({ to: "/", replace: true });
    case "Thread":
      return redirect({
        to: "/",
        search: { thread: destination.id },
        replace: true,
      });
    case "Event":
      return redirect({
        to: "/calendar",
        search: { event: destination.id },
        replace: true,
      });
    case "Document":
      return redirect({
        to: "/files",
        search: validateFilesSearch({ document: destination.id }),
        replace: true,
      });
    case "Run":
      return redirect({
        to: "/agents",
        search: validateAgentsSearch({ run: destination.id }),
        replace: true,
      });
    case "Issue": {
      const href = await issueUrl(objectUrl(destination.id)).catch(() => null);
      return href === null
        ? redirect({ to: "/", replace: true })
        : redirect({ href, replace: true });
    }
    default:
      return redirect({
        to: "/chat",
        search: validateChatSearch({
          conversation: destination.id,
          message,
        }),
        replace: true,
      });
  }
};

export const Route = createFileRoute("/o/$id")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): ObjectSearch => ({
    message: textOf(search.message),
    item: textOf(search.item),
  }),
  beforeLoad: async ({ params, search }) => {
    const destination = destinationOf(params.id);
    if (destination._tag !== "Shared") {
      throw await fullView(destination, search.message);
    }
  },
  loader: ({ params }) => retryHeldEdit(sessionStorage, params.id),
  head: () => ({ meta: [{ name: "robots", content: NOINDEX }] }),
  headers: () => ({ "X-Robots-Tag": NOINDEX }),
  component: SharedRoute,
});

function SharedRoute() {
  const { id } = Route.useParams();
  return <SharedPage id={id} />;
}
