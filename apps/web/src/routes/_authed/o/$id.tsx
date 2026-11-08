import { isObjectId, prefixOf } from "@avazal/schema/refs/object-id";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { validateChatSearch } from "@/chat/search/chat-search";
import { validateFilesSearch } from "@/documents/files/files-search";

const fullView = (id: string, message: string | undefined) => {
  if (!isObjectId(id)) {
    return redirect({ to: "/", replace: true });
  }
  switch (prefixOf(id)) {
    case "mthr":
      return redirect({ to: "/", search: { thread: id }, replace: true });
    case "cevt":
      return redirect({
        to: "/calendar",
        search: { event: id },
        replace: true,
      });
    case "doc":
      return redirect({
        to: "/files",
        search: validateFilesSearch({ document: id }),
        replace: true,
      });
    default:
      return redirect({
        to: "/chat",
        search: validateChatSearch({ conversation: id, message }),
        replace: true,
      });
  }
};

export const Route = createFileRoute("/_authed/o/$id")({
  validateSearch: (search: { readonly message?: unknown }) => ({
    message: typeof search.message === "string" ? search.message : undefined,
  }),
  beforeLoad: ({ params, search }) => {
    throw fullView(params.id, search.message);
  },
});
