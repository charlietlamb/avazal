import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { ArrowSquareInIcon, ArrowSquareOutIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useCallback } from "react";
import {
  TabActionsSlot,
  useTabActionsStore,
} from "@/components/chat/tabs/tab-actions-slot";
import { desktop } from "@/lib/desktop/desktop";
import { chatSearchOf } from "@/objects/use-open-object-link";
import { openInNewTab } from "@/panes/open-in-new-tab";
import { OpenOnWeb, ViewableActions } from "@/viewables/viewable-actions";
import { ViewableBar } from "@/viewables/viewable-bar";
import { ViewableFramedContext } from "@/viewables/viewable-framed";
import { ViewableHeading } from "@/viewables/viewable-heading";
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
  const { inPane } = usePaneScope();
  const slot = useTabActionsStore();
  const attachActions = useCallback(
    (element: HTMLElement | null) => {
      slot.set(element);
    },
    [slot]
  );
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
        <ViewableBar
          actions={
            <span className="contents has-[[data-body-actions]:not(:empty)]:[&>[data-frame-actions]]:hidden">
              <span
                className="contents"
                data-body-actions=""
                ref={attachActions}
              />
              <span className="contents" data-frame-actions="">
                <ViewableActions
                  viewable={viewable}
                  workspaceName={workspace}
                />
              </span>
            </span>
          }
        >
          <ViewableHeading
            kind={viewable.kind}
            title={viewable.title}
            workspaceName={workspace}
          />
          <span className="@2xl/viewable:flex hidden min-w-0 shrink-[3] text-label">
            {source}
          </span>
        </ViewableBar>
        <TabActionsSlot value={slot}>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
        </TabActionsSlot>
      </section>
    </ViewableFramedContext>
  );
}
