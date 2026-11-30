import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { eventTarget } from "@/access/share-targets";
import {
  eventDetailQuery,
  listedEventDetail,
} from "@/calendar/calendar-queries";
import { EventActions } from "@/calendar/events/event-actions";
import {
  eventWhen,
  noteParts,
  plainNotes,
} from "@/calendar/events/event-details";
import { EventGuests } from "@/calendar/events/event-guests";
import { EventThreadCard } from "@/calendar/events/event-thread-card";
import { ShareAccess } from "@/components/access/share/share-access";
import { CloseIcon } from "@/components/icons/app-icons";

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
  const shareTarget =
    detail === undefined
      ? null
      : eventTarget(detail, eventWhen(detail, timeZone));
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
          {shareTarget === null ? null : (
            <div className="-my-2.5">
              <ShareAccess target={shareTarget} />
            </div>
          )}
          <EventActions detail={detail} />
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
