import { localDateKey } from "@avazal/schema/zoned-time";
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

const HEADER_BUTTON = `flex size-5 items-center justify-center rounded-tile text-ink-faint outline-none hover:bg-alpha-4 ${FOCUS_RING} [&_svg]:size-3`;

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
    <aside
      aria-label={title}
      className="flex w-95 shrink-0 flex-col border-border border-l max-lg:hidden"
      data-linked-pane={link.kind}
    >
      <header className="flex h-8 shrink-0 items-center gap-1 border-border border-b pr-4 pl-5">
        <span className="mr-auto font-medium text-ink text-xs">{title}</span>
        <OpenInApp link={link} />
        <Link
          aria-label={`Close ${title.toLowerCase()}`}
          className={HEADER_BUTTON}
          search={linkedSearch(null)}
          to="."
        >
          <CloseIcon />
        </Link>
      </header>
      {link.kind === "mail-thread" ? (
        <LinkedMailThread key={link.threadId} threadId={link.threadId} />
      ) : (
        <LinkedEventDay date={link.date} key={localDateKey(link.date)} />
      )}
    </aside>
  );
}
