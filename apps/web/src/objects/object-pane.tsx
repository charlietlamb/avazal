import { DocumentId } from "@avazal/schema/documents/documents";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Schema } from "effect";
import { useState } from "react";
import { EventPane } from "@/calendar/events/event-pane";
import { CloseIcon } from "@/components/icons/app-icons";
import { documentQuery } from "@/documents/api/documents-queries";
import { DocumentReader } from "@/documents/document/document-reader";
import { SlackDocumentDirectory } from "@/documents/slack/slack-document-directory";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { patchSearch } from "@/mail/state/mail-navigation";
import { MailThreadBody } from "@/objects/mail-thread-body";
import { type PaneId, withPane } from "@/objects/object-pane-search";

const HEADER_BUTTON = `flex size-7 items-center justify-center rounded-tile text-ink-faint outline-none hover:bg-alpha-4 ${FOCUS_RING} [&_svg]:size-3.5`;

function PaneFrame({
  children,
  open,
  title,
}: {
  readonly children: React.ReactNode;
  readonly open: React.ReactNode;
  readonly title: string;
}) {
  return (
    <SidePane aria-label={title} data-object-pane>
      <SidePane.Header size="pane">
        <HeaderBar.Title className="mr-auto">{title}</HeaderBar.Title>
        {open}
        <Link
          aria-label={`Close ${title.toLowerCase()}`}
          className={HEADER_BUTTON}
          search={withPane(null)}
          to="."
        >
          <CloseIcon />
        </Link>
      </SidePane.Header>
      {children}
    </SidePane>
  );
}

function DocumentBody({ id }: { readonly id: DocumentId }) {
  const query = useQuery(documentQuery(id));
  if (query.data === undefined) {
    return query.isError ? (
      <div className="flex flex-1 justify-center px-5 pt-12">
        <EmptyState variant="pane">
          <EmptyState.Title>This document isn't available</EmptyState.Title>
        </EmptyState>
      </div>
    ) : null;
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-5 [scrollbar-gutter:stable]">
      <SlackDocumentDirectory
        markdown={query.data.markdown}
        workspaceId={query.data.source?.workspaceId}
      >
        <DocumentReader markdown={query.data.markdown} />
      </SlackDocumentDirectory>
    </div>
  );
}

function EventObjectPane({ id }: { readonly id: string }) {
  const navigate = useNavigate();
  const [now] = useState(() => new Date());
  return (
    <EventPane
      eventId={id}
      now={now}
      onClose={() => navigate({ to: ".", search: withPane(null) })}
      timeZone={browserTimeZone()}
    />
  );
}

const isDocumentId = Schema.is(DocumentId);

export function ObjectPane({ id }: { readonly id: PaneId }) {
  if (id.startsWith("cevt_")) {
    return <EventObjectPane id={id} />;
  }
  if (isDocumentId(id)) {
    return (
      <PaneFrame
        open={
          <Link
            aria-label="Open in Files"
            className={HEADER_BUTTON}
            search={{ document: id }}
            title="Open in Files"
            to="/w/files"
          >
            <ArrowSquareOutIcon weight="bold" />
          </Link>
        }
        title="Document"
      >
        <DocumentBody id={id} key={id} />
      </PaneFrame>
    );
  }
  return (
    <PaneFrame
      open={
        <Link
          aria-label="Open in Mail"
          className={HEADER_BUTTON}
          search={patchSearch({ thread: id })({})}
          title="Open in Mail"
          to="/w"
        >
          <ArrowSquareOutIcon weight="bold" />
        </Link>
      }
      title="Email thread"
    >
      <MailThreadBody key={id} threadId={id} />
    </PaneFrame>
  );
}
