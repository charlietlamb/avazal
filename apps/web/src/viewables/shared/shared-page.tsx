import type { ViewableKind } from "@avazal/schema/refs/viewable";
import type {
  SharedDocument,
  SharedViewable,
  ShareToken,
} from "@avazal/schema/refs/viewable-share";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { PanePlane } from "@/components/shell/pane-plane";
import { DOCUMENT_BAR, DocumentCrumb } from "@/viewables/document-crumb";
import { MadeWithAvazal } from "@/viewables/shared/made-with-avazal";
import { SharedBody } from "@/viewables/shared/shared-body";
import { sharedViewableQuery } from "@/viewables/shared/shared-queries";
import { SharedUnavailable } from "@/viewables/shared/shared-unavailable";

const kindOf = (content: SharedViewable): ViewableKind => {
  switch (content._tag) {
    case "Canvas":
      return "canvas";
    case "List":
      return "list";
    case "Todo":
      return "todo";
    default:
      return content.kind;
  }
};

function DocumentBar({ children }: { readonly children: ReactNode }) {
  return (
    <header
      className={cn(
        "flex shrink-0 items-center gap-2 border-border border-b",
        DOCUMENT_BAR
      )}
    >
      {children}
      <MadeWithAvazal className="ml-auto pl-3" />
    </header>
  );
}

/* Paper E1: the real bar at once, skeleton lines at the column's geometry. */
function SharedLoading() {
  return (
    <div
      aria-busy
      className="flex min-h-0 flex-1 flex-col"
      data-shared-loading=""
    >
      <DocumentBar>
        <span className="skeleton-block h-3 w-40 rounded-sm" />
      </DocumentBar>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]">
        <div className="flex flex-col items-center px-5 pt-12 pb-10 sm:px-6">
          <div className="flex w-170 max-w-full flex-col gap-4">
            <span className="skeleton-block h-7 w-2/5 rounded-md" />
            <span className="skeleton-block h-3 w-1/4 rounded-sm" />
            <span className="skeleton-block mt-3 h-3 w-full rounded-sm" />
            <span className="skeleton-block h-3 w-11/12 rounded-sm" />
            <span className="skeleton-block h-3 w-3/5 rounded-sm" />
          </div>
        </div>
      </div>
    </div>
  );
}

function SharedDocumentPage({
  document,
  token,
}: {
  readonly document: SharedDocument;
  readonly token: ShareToken;
}) {
  const { content } = document;
  const kind = kindOf(content);
  return (
    <section
      aria-label={content.title}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-panel"
      data-shared-viewable={kind}
      data-viewable={kind}
    >
      <DocumentBar>
        <DocumentCrumb workspaceName={document.workspace} />
        <span
          className="min-w-0 truncate font-medium text-ink text-label"
          dir="auto"
        >
          {content.title}
        </span>
      </DocumentBar>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]">
        <SharedBody document={document} token={token} />
      </div>
    </section>
  );
}

export function SharedPage({ token }: { readonly token: ShareToken }) {
  const query = useQuery(sharedViewableQuery(token));
  if (query.isError) {
    return <SharedUnavailable />;
  }
  return (
    <PanePlane design="shared-page">
      {query.data === undefined ? (
        <SharedLoading />
      ) : (
        <SharedDocumentPage document={query.data} token={token} />
      )}
    </PanePlane>
  );
}
