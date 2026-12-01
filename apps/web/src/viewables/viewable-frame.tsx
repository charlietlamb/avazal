import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { chatSearchOf } from "@/objects/use-open-object-link";
import { usePaneBar } from "@/panes/frame/pane-header";
import { openInNewTab } from "@/panes/open-in-new-tab";
import { DOCUMENT_BAR, DocumentCrumb } from "@/viewables/document-crumb";
import { useCopyLink } from "@/viewables/share/use-copy-link";
import { ViewableShare } from "@/viewables/share/viewable-share";
import { ViewableFramedContext } from "@/viewables/viewable-framed";
import { ViewableMenu } from "@/viewables/viewable-menu";
import { ViewableTile } from "@/viewables/viewable-tile";
import type { Viewable } from "@/viewables/viewables";

function CopyLink({ viewable }: { readonly viewable: Viewable }) {
  const { CopyIcon, copied, copyLink } = useCopyLink();
  return (
    <IconButton
      aria-label={copied ? "Link copied" : "Copy link"}
      className="ml-1"
      look="header"
      onClick={() => copyLink(viewable.href)}
    >
      <CopyIcon weight="bold" />
    </IconButton>
  );
}

function OpenInNewTab({ viewable }: { readonly viewable: Viewable }) {
  return desktop === null ? (
    <a
      aria-label="Open in new tab"
      className={ICON_BUTTON_LOOKS.header}
      href={viewable.href}
      rel="noreferrer"
      target="_blank"
      title="Open in new tab"
    >
      <ArrowSquareOutIcon weight="bold" />
    </a>
  ) : (
    <IconButton
      aria-label="Open in new tab"
      look="header"
      onClick={() => openInNewTab(viewable.href)}
      title="Open in new tab"
    >
      <ArrowSquareOutIcon weight="bold" />
    </IconButton>
  );
}

function OpenInAvazal({ viewable }: { readonly viewable: Viewable }) {
  const { summary } = viewable;
  if (summary._tag === "Artifact") {
    return (
      <Link
        className={buttonVariants({ variant: "hairline", size: "compact-md" })}
        search={{ run: summary.runId }}
        to="/agents"
      >
        <span className="px-2.5">Open run</span>
      </Link>
    );
  }
  const search = chatSearchOf(summary);
  return search === null ? null : (
    <Link
      className={buttonVariants({ variant: "hairline", size: "compact-md" })}
      search={search}
      to="/chat"
    >
      <span className="px-2.5">Open in Avazal</span>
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
  const [sharing, setSharing] = useState(false);
  return (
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
        <span className="ml-auto flex shrink-0 items-center gap-0.5">
          <ViewableShare
            onOpenChange={setSharing}
            open={sharing}
            viewable={viewable}
            workspaceName={workspace}
          />
          <CopyLink viewable={viewable} />
          {inPane ? (
            <OpenInNewTab viewable={viewable} />
          ) : (
            <OpenInAvazal viewable={viewable} />
          )}
          <ViewableMenu onShare={() => setSharing(true)} viewable={viewable} />
        </span>
        {bar.trail}
      </header>
      <ViewableFramedContext value>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      </ViewableFramedContext>
    </section>
  );
}
