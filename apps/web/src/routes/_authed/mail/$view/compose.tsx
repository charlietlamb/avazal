import { DraftId } from "@avazal/schema/mail";
import { createFileRoute } from "@tanstack/react-router";
import { ComposePane } from "@/components/mail/compose-pane";
import { composeQuery } from "@/mail/mail-queries";

interface ComposeSearch {
  readonly draft?: string;
}

export const Route = createFileRoute("/_authed/mail/$view/compose")({
  validateSearch: (search: Record<string, unknown>): ComposeSearch =>
    typeof search.draft === "string" ? { draft: search.draft } : {},
  loaderDeps: ({ search }) => ({ draft: search.draft }),
  loader: ({ context, deps }) =>
    deps.draft
      ? context.queryClient.ensureQueryData(
          composeQuery(DraftId.make(deps.draft))
        )
      : null,
  component: ComposeRoute,
});

function ComposeRoute() {
  const { draft } = Route.useSearch();
  return <ComposePane draftId={draft ? DraftId.make(draft) : null} />;
}
