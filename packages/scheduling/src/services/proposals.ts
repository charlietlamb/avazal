import { Database } from "@avazal/db/client";
import { CalendarDate } from "@avazal/schema/calendar";
import { hasCapability } from "@avazal/schema/deliverability";
import type { ProposedSlot } from "@avazal/schema/mail-ai";
import type { MeetingRequest, ProposedSlots } from "@avazal/schema/meeting";
import type { SlotRequest, TimeZone } from "@avazal/schema/scheduling";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { localMidnight } from "../domain/busy";
import { MINUTE } from "../domain/interval";
import { slotLabel } from "../domain/slot-label";
import { takenSlots } from "../domain/taken-slots";
import { readGmailAccounts } from "../repositories/calendar-busy";
import { Availability, type AvailabilityShape } from "./availability";

const DAY = 24 * 60 * MINUTE;
const MAX_DAYS = 31;

export interface ProposalsShape {
  readonly propose: (
    userId: string,
    request: MeetingRequest,
    ownerZone: TimeZone
  ) => Effect.Effect<Option.Option<ProposedSlots>>;
  readonly recheck: (
    userId: string,
    proposed: ProposedSlots
  ) => Effect.Effect<readonly ProposedSlot[]>;
}

export class Proposals extends Context.Tag("@avazal/scheduling/Proposals")<
  Proposals,
  ProposalsShape
>() {}

const nextDay = (date: CalendarDate) =>
  CalendarDate.make(
    new Date(Date.parse(`${date}T00:00:00Z`) + DAY).toISOString().slice(0, 10)
  );

const windowOf = ({ from, to }: MeetingRequest["window"], zone: TimeZone) => {
  const start = localMidnight(from, zone);
  return {
    start,
    end: Math.min(localMidnight(nextDay(to), zone), start + MAX_DAYS * DAY),
  };
};

const theirZone = (request: MeetingRequest) =>
  request.theirTimeZone === null
    ? {}
    : { theirTimeZone: request.theirTimeZone };

export const makeProposals = ({
  availability,
  hasCalendar,
}: {
  readonly availability: AvailabilityShape;
  readonly hasCalendar: (userId: string) => Effect.Effect<boolean>;
}): ProposalsShape => {
  const slotRequest = (
    request: MeetingRequest,
    window: SlotRequest["window"],
    durationMinutes: number,
    excludedDays: SlotRequest["excludedDays"]
  ): SlotRequest => ({
    window,
    durationMinutes,
    excludedDays,
    attendees: request.attendees,
    ...theirZone(request),
    allowFocus: false,
  });

  return {
    propose: (userId, request, ownerZone) =>
      Effect.gen(function* () {
        const window = windowOf(request.window, ownerZone);
        if (window.end <= window.start || !(yield* hasCalendar(userId))) {
          return Option.none<ProposedSlots>();
        }
        const { slots } = yield* availability.suggest(
          userId,
          slotRequest(
            request,
            window,
            request.durationMinutes,
            request.excludedDays
          )
        );
        if (slots.length === 0) {
          return Option.none<ProposedSlots>();
        }
        return Option.some<ProposedSlots>({
          request,
          slots: slots.map(({ start, end }) => {
            const slot = { start: new Date(start), end: new Date(end) };
            return {
              ...slot,
              label: slotLabel(slot, ownerZone, request.theirTimeZone),
            };
          }),
          taken: [],
          computedAt: new Date(yield* Clock.currentTimeMillis),
        });
      }).pipe(Effect.withSpan("Proposals.propose")),
    recheck: (userId, proposed) =>
      Effect.forEach(
        proposed.slots,
        (slot) =>
          availability
            .suggest(
              userId,
              slotRequest(
                proposed.request,
                { start: slot.start.getTime(), end: slot.end.getTime() },
                (slot.end.getTime() - slot.start.getTime()) / MINUTE,
                []
              ),
              // Holds are ours; only a real meeting books an offered time.
              { holds: "free" }
            )
            .pipe(Effect.map(({ slots }) => slots)),
        { concurrency: "unbounded" }
      ).pipe(
        Effect.map((free) => takenSlots(proposed.slots, free.flat())),
        Effect.withSpan("Proposals.recheck", {
          attributes: { slots: proposed.slots.length },
        })
      ),
  };
};

export const ProposalsLive = Layer.effect(
  Proposals,
  Effect.gen(function* () {
    const db = yield* Database;
    return Proposals.of(
      makeProposals({
        availability: yield* Availability,
        hasCalendar: (userId) =>
          Effect.promise(() => readGmailAccounts(db, userId)).pipe(
            Effect.map((accounts) =>
              accounts.some(({ scope }) => hasCapability(scope, "calendar"))
            )
          ),
      })
    );
  })
);
