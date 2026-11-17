import { CalendarProvider } from "@avazal/calendar/ports/calendar-provider";
import { Database } from "@avazal/db/client";
import {
  type ConfirmRequest,
  type Meeting,
  MeetingUnavailable,
} from "@avazal/schema/calendar/invites";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { hasCapability } from "@avazal/schema/providers/capability";
import { Context, Effect, Layer, Option } from "effect";
import { meetingEventId } from "../domain/meeting-event";
import {
  calendarAccountOf,
  hasSyncedEvent,
  readPrimaryCalendarId,
} from "../repositories/calendar-accounts";
import { ownedDrafts } from "../repositories/owned-drafts";
import { Proposals } from "./proposals";

export interface ConfirmMeetingShape {
  readonly confirm: (
    viewer: Session,
    request: ConfirmRequest
  ) => Effect.Effect<Meeting, MeetingUnavailable>;
  readonly meeting: (
    viewer: Session,
    draftId: string
  ) => Effect.Effect<Meeting | null>;
}

export class ConfirmMeeting extends Context.Tag(
  "@avazal/scheduling/ConfirmMeeting"
)<ConfirmMeeting, ConfirmMeetingShape>() {}

const unavailable = (reason: MeetingUnavailable["reason"]) =>
  new MeetingUnavailable({ reason });

export const ConfirmMeetingLive = Layer.effect(
  ConfirmMeeting,
  Effect.gen(function* () {
    const db = yield* Database;
    const drafts = yield* ownedDrafts;
    const accountsOf = yield* calendarAccountOf;
    const calendar = yield* CalendarProvider;
    const proposals = yield* Proposals;

    const accepted = (viewer: Session, draftId: string) =>
      drafts(viewer, draftId).pipe(
        Effect.flatMap((draft) =>
          draft.acceptance === null
            ? Effect.fail(unavailable("NoDraft"))
            : Effect.succeed({ ...draft, acceptance: draft.acceptance })
        ),
        Effect.catchTag("NoSuchElementException", () =>
          Effect.fail(unavailable("NoDraft"))
        )
      );

    const primaryCalendar = (viewer: Session, accountId: string) =>
      Effect.gen(function* () {
        const { accounts } = yield* accountsOf(viewer);
        const found = Option.fromNullable(
          accounts.find(
            (account) =>
              account.id === accountId &&
              hasCapability(account.scope, "calendar")
          )
        );
        if (Option.isNone(found)) {
          return yield* unavailable("NoCalendar");
        }
        const account = found.value;
        const [primary] = yield* Effect.promise(() =>
          readPrimaryCalendarId(db, account.id)
        );
        const calendarId = primary?.googleId ?? account.email;
        return calendarId === null
          ? yield* unavailable("NoCalendar")
          : { accountId: account.id, calendarId };
      });

    return ConfirmMeeting.of({
      confirm: (viewer, { attendees, draftId, force }) =>
        Effect.gen(function* () {
          const draft = yield* accepted(viewer, draftId);
          const { acceptance, subject } = draft;
          const { slot } = acceptance;
          const taken = force
            ? []
            : yield* proposals.recheck(viewer, {
                request: acceptance.request,
                slots: [slot],
              });
          if (taken.length > 0) {
            return yield* unavailable("Conflict");
          }
          const { accountId, calendarId } = yield* primaryCalendar(
            viewer,
            draft.accountId
          );
          yield* calendar
            .insertMeeting(accountId, calendarId, {
              id: meetingEventId(draftId, slot.start),
              summary: subject,
              start: slot.start,
              end: slot.end,
              attendees: [
                ...new Set(attendees.map((line) => parseAddress(line).email)),
              ],
            })
            .pipe(Effect.mapError(() => unavailable("NoCalendar")));
          return { start: slot.start, end: slot.end };
        }).pipe(
          Effect.withSpan("ConfirmMeeting.confirm"),
          Effect.annotateLogs({ draftId })
        ),
      meeting: (viewer, draftId) =>
        accepted(viewer, draftId).pipe(
          Effect.flatMap(({ accountId, acceptance: { slot } }) =>
            Effect.promise(() =>
              hasSyncedEvent(db, accountId, meetingEventId(draftId, slot.start))
            ).pipe(
              Effect.map((rows) =>
                rows.length > 0 ? { start: slot.start, end: slot.end } : null
              )
            )
          ),
          Effect.orElseSucceed(() => null),
          Effect.withSpan("ConfirmMeeting.meeting")
        ),
    });
  })
);
