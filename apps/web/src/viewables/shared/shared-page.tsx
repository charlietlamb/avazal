import type { ViewableKind } from "@avazal/schema/refs/viewable";
import type {
  SharedViewable,
  ShareToken,
} from "@avazal/schema/refs/viewable-share";
import { useQuery } from "@tanstack/react-query";
import { SharedBody } from "@/viewables/shared/shared-body";
import { sharedViewableQuery } from "@/viewables/shared/shared-queries";
import { SharedUnavailable } from "@/viewables/shared/shared-unavailable";
import { ViewableTile } from "@/viewables/viewable-tile";

const kindOf = (shared: SharedViewable): ViewableKind => {
  switch (shared._tag) {
    case "Canvas":
      return "canvas";
    case "Todo":
      return "todo";
    default:
      return shared.kind;
  }
};

function SharedViewablePage({
  shared,
  token,
}: {
  readonly shared: SharedViewable;
  readonly token: ShareToken;
}) {
  const kind = kindOf(shared);
  return (
    <section
      aria-label={shared.title}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-panel"
      data-shared-viewable={kind}
      data-viewable={kind}
    >
      <header className="flex h-11 shrink-0 items-center gap-2 border-border border-b px-3">
        <ViewableTile kind={kind} />
        <h1
          className="min-w-0 truncate font-medium text-ink text-label"
          dir="auto"
        >
          {shared.title}
        </h1>
      </header>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <SharedBody shared={shared} token={token} />
      </div>
    </section>
  );
}

/* A public link: one object, read-only, with nothing of its workspace beyond the title. */
export function SharedPage({ token }: { readonly token: ShareToken }) {
  const query = useQuery(sharedViewableQuery(token));
  if (query.isError) {
    return <SharedUnavailable />;
  }
  return query.data === undefined ? null : (
    <SharedViewablePage shared={query.data} token={token} />
  );
}
