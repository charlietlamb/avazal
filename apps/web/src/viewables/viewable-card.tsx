import type { Attachment } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { useQuery } from "@tanstack/react-query";
import { createContext, type ReactNode, use, useState } from "react";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { refQuery } from "@/objects/ref-queries";
import { referenceStatus } from "@/tasks/todo-status";
import { ViewableLink } from "@/viewables/viewable-link";
import { viewableLinksOf } from "@/viewables/viewable-links";
import { ViewableTile } from "@/viewables/viewable-tile";
import { viewableMeta, viewableOf } from "@/viewables/viewables";

const CardedLinksContext = createContext(false);

export const useCardedLinks = () => use(CardedLinksContext);

export function CardedLinks({ children }: { readonly children: ReactNode }) {
  return <CardedLinksContext value>{children}</CardedLinksContext>;
}

function ViewableCard({
  objectRef,
  url,
}: {
  readonly objectRef: ObjectRef;
  readonly url: string;
}) {
  const [now] = useState(() => new Date());
  const summary = useQuery(refQuery(url, objectRef)).data;
  const viewable = summary ? viewableOf(summary) : null;
  if (viewable === null) {
    return null;
  }
  const status = referenceStatus(viewable.summary);
  return (
    <ViewableLink
      className="group/viewable flex h-13 w-90 max-w-full items-center gap-2.5 rounded-md pr-3 pl-2.5 outline-none ring-1 ring-border ring-inset hover:bg-alpha-4 focus-visible:ring-ring"
      data-viewable-card={viewable.kind}
      href={viewable.href}
      title="Open in side panel"
    >
      {status === null ? (
        <ViewableTile kind={viewable.kind} size="md" />
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-alpha-4 shadow-line">
          <TodoStatusIcon status={status.group} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-ink text-label leading-5">
          {viewable.title}
        </span>
        <span
          className="truncate text-ink-faint text-xs leading-4"
          data-viewable-meta=""
        >
          {viewableMeta(viewable, now)}
        </span>
      </span>
      <span className="flex size-6 shrink-0 items-center justify-center text-icon group-hover/viewable:text-ink-muted [&_svg]:size-3.5">
        <PaneGlyph />
      </span>
    </ViewableLink>
  );
}

export function ViewableCards({
  attachments,
  content,
}: {
  readonly attachments: readonly Attachment[];
  readonly content: RichText;
}) {
  const links = viewableLinksOf(content, attachments);
  return links.length === 0 ? null : (
    <div className="mt-1.5 flex flex-wrap gap-2" data-viewable-cards="">
      {links.map(({ ref, url }) => (
        <ViewableCard key={url} objectRef={ref} url={url} />
      ))}
    </div>
  );
}
