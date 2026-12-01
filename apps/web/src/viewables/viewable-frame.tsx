import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowSquareInIcon, ArrowSquareOutIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  TabActionsSlot,
  useTabActionsStore,
} from "@/components/chat/tabs/tab-actions-slot";
import { desktop } from "@/lib/desktop/desktop";
import { chatSearchOf } from "@/objects/use-open-object-link";
import { usePaneBar } from "@/panes/frame/pane-header";
import { openInNewTab } from "@/panes/open-in-new-tab";
import { DOCUMENT_BAR, DocumentCrumb } from "@/viewables/document-crumb";
import { OpenOnWeb, ViewableActions } from "@/viewables/viewable-actions";
import { ViewableFramedContext } from "@/viewables/viewable-framed";
import { ViewableTile } from "@/viewables/viewable-tile";
import type { Viewable } from "@/viewables/viewables";

function OpenInNewTab({ viewable }: { readonly viewable: Viewable }) {
  return desktop === null ? (
    <OpenOnWeb viewable={viewable} />
  ) : (
    <IconButton
      aria-label="Open in new tab"
      look="header"
      onClick={() => openInNewTab(viewable.href)}
      title="Open in new tab"
    >
      <ArrowSquareOutIcon aria-hidden="true" />
    </IconButton>
  );
}

function OpenInAvazal({ viewable }: { readonly viewable: Viewable }) {
  const { summary } = viewable;
  if (summary._tag === "Artifact") {
    return (
      <Link
        aria-label="Open run"
        className={ICON_BUTTON_LOOKS.header}
        search={{ run: summary.runId }}
        title="Open run"
        to="/agents"
      >
        <ArrowSquareInIcon aria-hidden="true" />
      </Link>
    );
  }
  const search = chatSearchOf(summary);
  return search === null ? null : (
    <Link
      aria-label="Open in Avazal"
      className={ICON_BUTTON_LOOKS.header}
      search={search}
      title="Open in Avazal"
      to="/chat"
    >
      <ArrowSquareInIcon aria-hidden="true" />
    </Link>
  );
}

/* Paper V1 and V2: one header for every viewable kind over the kind's own body,
   as a split pane's bar or full width on the object's own page. */
export function ViewableFrame({
  children,
  source,
  viewable,
  workspaceName: workspace,
}: {
  readonly children: ReactNode;
  readonly source: ReactNode;
  readonly viewable: Viewable;
  readonly workspaceName: string | null;
}) {
  const bar = usePaneBar();
  const inPane = bar.id !== null;
  const slot = useTabActionsStore();
  const opener = inPane ? (
    <OpenInNewTab viewable={viewable} />
  ) : (
    <OpenInAvazal viewable={viewable} />
  );
  return (
    <ViewableFramedContext value={{ opener }}>
      <section
        aria-label={viewable.title}
        className="flex min-h-0 min-w-0 flex-1 flex-col bg-panel"
        data-viewable={viewable.kind}
      >
        <header
          className={cn(
            "@container/viewable flex shrink-0 items-center gap-2 border-border border-b",
            inPane ? "h-11 pr-2.5 pl-3" : DOCUMENT_BAR,
            bar.className
          )}
          data-pane-drag={bar.id ?? undefined}
        >
          {bar.lead}
          {inPane ? (
            <ViewableTile kind={viewable.kind} />
          ) : (
            <DocumentCrumb workspaceName={workspace} />
          )}
          <h1
            className="min-w-0 shrink truncate font-medium text-ink text-label"
            data-pane-title={inPane ? "" : undefined}
            dir="auto"
          >
            {viewable.title}
          </h1>
          <span className="@2xl/viewable:flex hidden min-w-0 shrink-[3] text-label">
            {source}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-0.5 has-[[data-body-actions]:not(:empty)]:[&>[data-frame-actions]]:hidden">
            <span className="contents" data-body-actions="" ref={slot.set} />
            <span className="contents" data-frame-actions="">
              <ViewableActions viewable={viewable} workspaceName={workspace} />
            </span>
          </span>
          {bar.trail}
        </header>
        <TabActionsSlot value={slot}>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
        </TabActionsSlot>
      </section>
    </ViewableFramedContext>
  );
}
