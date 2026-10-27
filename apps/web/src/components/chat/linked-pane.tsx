import { localDateKey } from "@avazal/schema/zoned-time";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { eventSearch } from "@/calendar/calendar-search";
import { linkedSearch } from "@/chat/chat-view";
import type { CrossLink } from "@/chat/cross-link";
import { LinkedEventDay } from "@/components/chat/linked-event-day";
import { LinkedMailThread } from "@/components/chat/linked-mail-thread";
import { CloseIcon } from "@/components/mail/nav-icons";
import { patchSearch } from "@/mail/mail-navigation";

const HEADER_BUTTON = `flex size-7 items-center justify-center rounded-tile text-ink-faint outline-none hover:bg-alpha-4 ${FOCUS_RING} [&_svg]:size-3.5`;

function OpenInApp({ link }: { readonly link: CrossLink }) {
  return link.kind === "mail-thread" ? (
    <Link
      aria-label="Open in Mail"
      className={HEADER_BUTTON}
      search={patchSearch({ thread: link.threadId })({})}
      title="Open in Mail"
      to="/"
    >
      <ArrowSquareOutIcon weight="bold" />
    </Link>
  ) : (
    <Link
      aria-label="Open in Calendar"
      className={HEADER_BUTTON}
      search={eventSearch(link.date, link.eventId)}
      title="Open in Calendar"
      to="/calendar"
    >
      <ArrowSquareOutIcon weight="bold" />
    </Link>
  );
}

const TITLE: Record<CrossLink["kind"], string> = {
  "mail-thread": "Email thread",
  "calendar-event": "Calendar",
};

export function LinkedPane({ link }: { readonly link: CrossLink }) {
  const title = TITLE[link.kind];
  return (
    <SidePane aria-label={title} data-linked-pane={link.kind}>
      <SidePane.Header size="pane">
        <HeaderBar.Title className="mr-auto">{title}</HeaderBar.Title>
        <OpenInApp link={link} />
        <Link
          aria-label={`Close ${title.toLowerCase()}`}
          className={HEADER_BUTTON}
          search={linkedSearch(null)}
          to="."
        >
          <CloseIcon />
        </Link>
      </SidePane.Header>
      {link.kind === "mail-thread" ? (
        <LinkedMailThread key={link.threadId} threadId={link.threadId} />
      ) : (
        <LinkedEventDay date={link.date} key={localDateKey(link.date)} />
      )}
    </SidePane>
  );
}
