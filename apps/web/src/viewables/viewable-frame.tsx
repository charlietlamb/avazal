import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { useCopy } from "@avazal/ui/hooks/use-copy";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { cn } from "@avazal/ui/lib/utils";
import {
  ArrowSquareOutIcon,
  CaretRightIcon,
  CheckIcon,
  LinkIcon,
  LockSimpleIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { chatSearchOf } from "@/objects/use-open-object-link";
import { usePaneBar } from "@/panes/frame/pane-header";
import { ViewableFramedContext } from "@/viewables/viewable-framed";
import { ViewableMenu } from "@/viewables/viewable-menu";
import { ViewableTile } from "@/viewables/viewable-tile";
import type { Viewable } from "@/viewables/viewables";

const linkOf = (viewable: Viewable) =>
  new URL(viewable.href, window.location.origin).href;

/* Stage 1 shares with the workspace only; Public arrives with public links. */
function ViewableAccess({
  workspaceName,
}: {
  readonly workspaceName: string | null;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              buttonVariants({ variant: "hairline", size: "compact-md" }),
              "gap-1.5 px-2.5 text-ink-secondary"
            )}
            data-viewable-access="workspace"
          />
        }
      >
        <LockSimpleIcon className="size-3.5" weight="bold" />
        Workspace
      </TooltipTrigger>
      <TooltipContent side="bottom">
        Only members of {workspaceName ?? "this workspace"} can open the link
      </TooltipContent>
    </Tooltip>
  );
}

function CopyLink({ viewable }: { readonly viewable: Viewable }) {
  const { copied, copy } = useCopy();
  return (
    <IconButton
      aria-label={copied ? "Link copied" : "Copy link"}
      className="ml-1"
      look="header"
      onClick={() => copy(linkOf(viewable))}
    >
      {copied ? <CheckIcon weight="bold" /> : <LinkIcon weight="bold" />}
    </IconButton>
  );
}

function OpenInNewTab({ viewable }: { readonly viewable: Viewable }) {
  return (
    <a
      aria-label="Open in new tab"
      className={ICON_BUTTON_LOOKS.header}
      href={linkOf(viewable)}
      rel="noreferrer"
      target="_blank"
      title="Open in new tab"
    >
      <ArrowSquareOutIcon weight="bold" />
    </a>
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

function Breadcrumb({
  workspaceName,
}: {
  readonly workspaceName: string | null;
}) {
  return workspaceName === null ? null : (
    <span className="flex shrink-0 items-center gap-1.5 text-ink-muted text-label">
      {workspaceName}
      <CaretRightIcon className="size-3 text-ink-ghost" weight="bold" />
    </span>
  );
}

/* Paper V1 and V2: one header for every viewable kind over the kind's own body,
   as a split pane's bar or full width on the object's own page. */
export function ViewableFrame({
  children,
  source,
  viewable,
  workspaceName,
}: {
  readonly children: ReactNode;
  readonly source: ReactNode;
  readonly viewable: Viewable;
  readonly workspaceName?: string;
}) {
  const bar = usePaneBar();
  const directory = useChatDirectory();
  const workspace = workspaceName ?? directory.workspaceName;
  const inPane = bar.id !== null;
  return (
    <section
      aria-label={viewable.title}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-panel"
      data-viewable={viewable.kind}
    >
      <header
        className={cn(
          "@container/viewable flex h-11 shrink-0 items-center gap-2 border-border border-b pr-2.5 pl-3",
          bar.className
        )}
        data-pane-drag={bar.id ?? undefined}
      >
        {bar.lead}
        {inPane ? null : <Breadcrumb workspaceName={workspace} />}
        <ViewableTile kind={viewable.kind} />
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
          <ViewableAccess workspaceName={workspace} />
          <CopyLink viewable={viewable} />
          {inPane ? (
            <OpenInNewTab viewable={viewable} />
          ) : (
            <OpenInAvazal viewable={viewable} />
          )}
          <ViewableMenu viewable={viewable} />
        </span>
        {bar.trail}
      </header>
      <ViewableFramedContext value>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      </ViewableFramedContext>
    </section>
  );
}
