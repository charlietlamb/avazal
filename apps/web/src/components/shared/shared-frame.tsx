import type { Conversation } from "@avazal/schema/chat/chat";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { ArrowUpRightIcon, CaretRightIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import {
  isMember,
  linkAction,
  partnerOf,
} from "@/components/shared/shared-access";
import type {
  AccessibleObject,
  PresenceViewer,
} from "@/components/shared/shared-api";
import { SharedLinkBar } from "@/components/shared/shared-link-bar";
import { appLinkOf } from "@/components/shared/shared-links";
import { SharedPresence } from "@/components/shared/shared-presence";
import { SharedPullLine } from "@/components/shared/shared-pull-line";

const CRUMB = "truncate text-ink-faint text-label leading-4.5";
const CARET = (
  <CaretRightIcon aria-hidden className="size-3 shrink-0 text-ink-ghost" />
);

export function SharedFrame({
  children,
  conversation,
  id,
  object,
  viewers,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation | null;
  readonly id: string;
  readonly object: AccessibleObject;
  readonly viewers: readonly PresenceViewer[];
}) {
  const partner = partnerOf(object);
  const { viewer } = object;
  return (
    <main
      className="flex h-svh min-h-0 flex-col bg-panel text-ink"
      data-design="shared-page"
    >
      <header className="flex h-13 shrink-0 items-center gap-2 border-border border-b px-6">
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 flex-1 items-center gap-2"
        >
          <span
            aria-hidden
            className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-ink font-bold text-micro text-panel"
          >
            {object.workspaceName.slice(0, 1).toUpperCase()}
          </span>
          <span className={CRUMB}>{object.workspaceName}</span>
          {CARET}
          {conversation === null ? null : (
            <>
              <span className="flex min-w-0 items-center gap-1">
                <ConversationIcon
                  aria-hidden
                  className="size-3.25 shrink-0 text-ink-faint"
                  conversation={conversation}
                />
                <span className={CRUMB}>{conversation.name}</span>
              </span>
              {CARET}
            </>
          )}
          <h1 className="truncate font-semibold text-ink text-message leading-5">
            {object.title}
          </h1>
          {partner === undefined ? null : (
            <span className="inset-ring inset-ring-hairline flex h-5 shrink-0 items-center rounded-[5px] bg-chip px-1.5 font-medium text-ink-muted text-micro">
              Shared with {partner}
            </span>
          )}
        </nav>
        <SharedPresence viewers={viewers} />
        {viewer._tag === "Link" ? null : (
          <Link
            {...appLinkOf(id, object)}
            className={buttonVariants({ variant: "line", size: "mail" })}
          >
            Open in Avazal
            <ArrowUpRightIcon
              aria-hidden
              className="size-2.75 text-ink-muted"
            />
          </Link>
        )}
      </header>
      {viewer._tag === "Link" ? (
        <SharedLinkBar
          action={linkAction(object)}
          sharedBy={object._tag === "Run" ? undefined : object.sharerName}
        />
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1">{children}</div>
      {isMember(viewer) ? null : <SharedPullLine id={id} />}
    </main>
  );
}
