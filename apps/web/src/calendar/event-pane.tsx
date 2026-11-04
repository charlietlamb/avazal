import { HeaderBar } from "@avazal/ui/components/header-bar";
import { IconButton } from "@avazal/ui/components/icon-button";
import { SidePane } from "@avazal/ui/components/side-pane";
import { VideoCameraIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  eventDetailQuery,
  listedEventDetail,
} from "@/calendar/calendar-queries";
import {
  eventWhen,
  meetingLinkOf,
  noteParts,
  plainNotes,
} from "@/calendar/event-details";
import { EventGuests } from "@/calendar/event-guests";
import { EventResponse } from "@/calendar/event-response";
import { EventThreadCard } from "@/calendar/event-thread-card";
import { CloseIcon } from "@/components/mail/nav-icons";

export function EventPane({
  eventId,
  now,
  onClose,
  timeZone,
}: {
  readonly eventId: string;
  readonly now: Date;
  readonly onClose: () => void;
  readonly timeZone: string;
}) {
  const queryClient = useQueryClient();
  const query = useQuery({
    ...eventDetailQuery(eventId),
    placeholderData: () => listedEventDetail(queryClient, eventId),
  });
  const detail = query.data;
  const meeting = detail === undefined ? null : meetingLinkOf(detail);
  const invited =
    detail?.attendees.some(({ organizer, self }) => self && !organizer) ??
    false;
  return (
    <SidePane aria-label="Event details" data-event-pane>
      <SidePane.Header size="pane">
        <HeaderBar.Title className="flex min-w-0 flex-1 items-center gap-2 font-normal text-ink-muted text-xs">
          {detail === undefined ? null : (
            <>
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-xs bg-brand"
                style={
                  detail.calendar.color === null
                    ? undefined
                    : { backgroundColor: detail.calendar.color }
                }
              />
              <span className="truncate">{detail.calendar.summary}</span>
            </>
          )}
        </HeaderBar.Title>
        <IconButton
          aria-label="Close event"
          className="[&_svg]:size-3.5"
          onClick={onClose}
          size="lg"
          variant="toolbar"
        >
          <CloseIcon />
        </IconButton>
      </SidePane.Header>
      {detail === undefined ? (
        <SidePane.Body className="p-5">
          {query.isError ? (
            <p className="text-ink-muted text-label">
              This event isn't available any more.
            </p>
          ) : null}
        </SidePane.Body>
      ) : (
        <SidePane.Body className="gap-5 p-5">
          <header className="flex flex-col gap-2">
            <h2 className="font-semibold text-ink text-lead">
              {detail.title === "" ? "(No title)" : detail.title}
            </h2>
            <p className="text-ink-body text-label">
              {eventWhen(detail, timeZone)}
            </p>
          </header>
          {meeting === null && !invited ? null : (
            <div className="flex gap-2">
              {meeting === null ? null : (
                <a
                  className="flex h-7 flex-1 items-center justify-center gap-2 rounded-control bg-brand px-3 font-medium text-label text-primary-foreground outline-none hover:bg-brand/90 focus-visible:ring-2 focus-visible:ring-ring/40"
                  href={meeting}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <VideoCameraIcon className="size-3.5" />
                  Join meeting
                </a>
              )}
              <EventResponse detail={detail} />
            </div>
          )}
          <EventGuests attendees={detail.attendees} />
          {detail.thread === null ? null : (
            <EventThreadCard now={now} thread={detail.thread} />
          )}
          {detail.description === null ? null : (
            <section className="flex flex-col gap-1.5">
              <h3 className="font-medium text-ink-muted text-xs">Notes</h3>
              <p className="whitespace-pre-wrap break-words text-ink-body text-label">
                {noteParts(plainNotes(detail.description)).map((part, index) =>
                  part.link ? (
                    <a
                      className="text-brand-text underline-offset-2 hover:underline"
                      href={part.text}
                      key={`${index}-${part.text}`}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {part.text}
                    </a>
                  ) : (
                    <span key={`${index}-${part.text}`}>{part.text}</span>
                  )
                )}
              </p>
            </section>
          )}
        </SidePane.Body>
      )}
    </SidePane>
  );
}
