import { type Hold, HoldsUnavailable } from "@avazal/schema/holds";
import { StoredAcceptance } from "@avazal/schema/meeting";
import { Context, Effect, Layer, Schema } from "effect";
import { ownedDrafts } from "../repositories/holds";
import { Holds, ownedDraft } from "./holds";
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
    const drafts = yield* ownedDrafts;
    const holds = yield* Holds;
    const proposals = yield* Proposals;

    return ConfirmMeeting.of({
      confirm: (userId, draftId, force) =>
        Effect.gen(function* () {
          const { acceptance: stored, subject } = yield* ownedDraft(
            drafts,
            userId,
            draftId
          );
          const acceptance = yield* decodeAcceptance(stored).pipe(
            Effect.orElseFail(() => new HoldsUnavailable({ reason: "NoDraft" }))
          );
          const taken = force
            ? []
            : yield* proposals.recheck(userId, {
                request: acceptance.request,
                slots: [acceptance.slot],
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
