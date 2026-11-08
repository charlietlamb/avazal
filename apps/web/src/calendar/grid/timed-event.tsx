import type { CalendarEventView } from "@avazal/schema/calendar/api";
import { clock24 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { type CSSProperties, use } from "react";
import { EventBlock } from "@/calendar/events/event-block";
import { EventColorsContext } from "@/calendar/events/event-colors";
import type { TimedBlock } from "@/calendar/layout/calendar-layout";

type EventPhase = "past" | "live" | "next";

const percent = (fraction: number) => `${fraction * 100}%`;

const phaseOf = (event: CalendarEventView, now: Date | undefined) => {
  if (now === undefined || event.time._tag !== "Timed") {
    return "next";
  }
  if (event.time.end <= now) {
    return "past";
  }
  return event.time.start <= now ? "live" : "next";
};

const showOf = (event: CalendarEventView) => {
  if (event.availability === "free") {
    return "free";
  }
  return event.status === "tentative" ? "tentative" : "busy";
};

const titleInk = (phase: EventPhase, show: string) => {
  if (show === "free") {
    return "text-ink-muted";
  }
  return phase === "past" ? "text-ink-secondary" : "text-ink";
};

const timeInk = (phase: EventPhase) =>
  phase === "past" ? "text-ink-muted" : "text-ink-secondary";

const placement = ({ height, lane, lanes, top }: TimedBlock) => ({
  top: percent(top),
  height: `calc(${percent(height)} - 1px)`,
  left: `calc(${percent(lane / lanes)} + 2px)`,
  width: `calc(${percent(1 / lanes)} - 4px)`,
});

function EventLine({
  small,
  time,
  timeClass,
  title,
  titleClass,
}: {
  readonly small: boolean;
  readonly time: string;
  readonly timeClass: string;
  readonly title: string;
  readonly titleClass: string;
}) {
  return (
    <span className="flex h-full min-w-0 items-center @min-[300px]:justify-start justify-between gap-1.5 px-1.5">
      <span
        className={cn(
          "truncate font-medium",
          small ? "text-2xs leading-3.5" : "text-xs",
          titleClass
        )}
      >
        {title}
      </span>
      <span
        className={cn(
          "@max-[110px]:hidden shrink-0 text-2xs tabular-nums leading-3.5",
          timeClass
        )}
      >
        {time}
      </span>
    </span>
  );
}

function EventStack({
  lines,
  time,
  timeClass,
  title,
  titleClass,
}: {
  readonly lines: number;
  readonly time: string;
  readonly timeClass: string;
  readonly title: string;
  readonly titleClass: string;
}) {
  return (
    <span className="flex h-full min-w-0 flex-col px-1.5 py-1">
      <span
        className={cn(
          "@max-[100px]:truncate font-medium text-xs",
          lines === 1 ? "truncate" : "line-clamp-(--title-lines)",
          lines > 1 && "@max-[100px]:block",
          titleClass
        )}
        style={{ "--title-lines": lines } as CSSProperties}
      >
        {title}
      </span>
      <span className={cn("text-2xs tabular-nums leading-3.5", timeClass)}>
        {time}
      </span>
    </span>
  );
}

export function TimedEvent({
  block,
  now,
  timeZone,
}: {
  readonly block: TimedBlock;
  readonly now?: Date;
  readonly timeZone: string;
}) {
  const { event, shape } = block;
  const color = use(EventColorsContext).get(event.calendarId);
  const phase = phaseOf(event, now);
  const show = showOf(event);
  const time =
    event.time._tag === "Timed" ? clock24(event.time.start, timeZone) : "";
  const text = {
    time,
    timeClass: timeInk(phase),
    title: event.title,
    titleClass: titleInk(phase, show),
  };
  const box = placement(block);
  return (
    <>
      <EventBlock
        className={cn(
          "@container event-fill absolute overflow-hidden",
          shape.density === "bar" ? "rounded-xs" : "rounded-sm"
        )}
        data-event={event.title}
        data-phase={phase}
        data-show={show}
        data-tone={color === undefined ? "neutral" : "calendar"}
        eventId={event.id}
        style={{ ...box, "--event-color": color } as CSSProperties}
        title={`${event.title} ${time}`}
      >
        {shape.density === "line" ? (
          <EventLine small={shape.small} {...text} />
        ) : null}
        {shape.density === "stack" ? (
          <EventStack lines={shape.titleLines} {...text} />
        ) : null}
      </EventBlock>
      {block.caption ? (
        <span
          className="pointer-events-none absolute flex gap-1.5 px-0.5 text-2xs leading-3.5"
          style={{
            top: percent(block.top + block.height),
            left: box.left,
            width: box.width,
          }}
        >
          <span className="truncate text-ink-muted">{event.title}</span>
          <span className="shrink-0 text-ink-faint tabular-nums">{time}</span>
        </span>
      ) : null}
    </>
  );
}
