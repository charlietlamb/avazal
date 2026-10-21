import { Database } from "@avazal/db/client";
import { mailAccount, mailDraft, mailThread } from "@avazal/db/schema";
import { type Hold, HoldsUnavailable } from "@avazal/schema/holds";
import { StoredAcceptance } from "@avazal/schema/meeting";
import { and, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import { Holds } from "./holds";
import { Proposals } from "./proposals";

export interface ConfirmMeetingShape {
  readonly confirm: (
    userId: string,
    draftId: string,
    force: boolean
  ) => Effect.Effect<Hold, HoldsUnavailable>;
}

export class ConfirmMeeting extends Context.Tag(
  "@avazal/scheduling/ConfirmMeeting"
)<ConfirmMeeting, ConfirmMeetingShape>() {}

const decodeAcceptance = Schema.decodeUnknownOption(StoredAcceptance);

export const ConfirmMeetingLive = Layer.effect(
  ConfirmMeeting,
  Effect.gen(function* () {
    const db = yield* Database;
    const holds = yield* Holds;
    const proposals = yield* Proposals;

    const accepted = (userId: string, draftId: string) =>
      Effect.promise(() =>
        db
          .select({
            acceptance: mailDraft.acceptance,
            subject: mailThread.subject,
          })
          .from(mailDraft)
          .innerJoin(mailAccount, eq(mailAccount.id, mailDraft.accountId))
          .innerJoin(mailThread, eq(mailThread.id, mailDraft.threadId))
          .where(and(eq(mailDraft.id, draftId), eq(mailAccount.userId, userId)))
      ).pipe(
        Effect.flatMap(([row]) =>
          Option.match(
            Option.flatMap(Option.fromNullable(row), ({ acceptance }) =>
              decodeAcceptance(acceptance)
            ),
            {
              onNone: () =>
                Effect.fail(new HoldsUnavailable({ reason: "NoDraft" })),
              onSome: (acceptance) =>
                Effect.succeed({ acceptance, subject: row?.subject ?? "" }),
            }
          )
        )
      );

    return ConfirmMeeting.of({
      confirm: (userId, draftId, force) =>
        Effect.gen(function* () {
          const { acceptance, subject } = yield* accepted(userId, draftId);
          const taken = force
            ? []
            : yield* proposals.recheck(userId, {
                request: acceptance.request,
                slots: [acceptance.slot],
                taken: [],
                computedAt: new Date(yield* Clock.currentTimeMillis),
              });
          if (taken.length > 0) {
            return yield* new HoldsUnavailable({ reason: "Conflict" });
          }
          return yield* holds.confirm(userId, draftId, acceptance.slot, {
            summary: subject,
            attendees: acceptance.attendees,
            conference: true,
          });
        }).pipe(
          Effect.withSpan("ConfirmMeeting.confirm"),
          Effect.annotateLogs({ draftId })
        ),
    });
  })
);
