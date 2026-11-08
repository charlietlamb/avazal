import {
  type ConfirmRequest,
  type Hold,
  HoldsUnavailable,
} from "@avazal/schema/calendar/holds";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { Context, Effect, Layer } from "effect";
import { ownedDrafts } from "../repositories/owned-drafts";
import { ownedDraft } from "./hold-placement";
import { Holds } from "./holds";
import { Proposals } from "./proposals";

export interface ConfirmMeetingShape {
  readonly confirm: (
    userId: string,
    request: ConfirmRequest
  ) => Effect.Effect<Hold, HoldsUnavailable>;
}

export class ConfirmMeeting extends Context.Tag(
  "@avazal/scheduling/ConfirmMeeting"
)<ConfirmMeeting, ConfirmMeetingShape>() {}

export const ConfirmMeetingLive = Layer.effect(
  ConfirmMeeting,
  Effect.gen(function* () {
    const drafts = yield* ownedDrafts;
    const holds = yield* Holds;
    const proposals = yield* Proposals;

    return ConfirmMeeting.of({
      confirm: (userId, { attendees, draftId, force }) =>
        Effect.gen(function* () {
          const { acceptance, subject } = yield* ownedDraft(
            drafts,
            userId,
            draftId
          );
          if (acceptance === null) {
            return yield* new HoldsUnavailable({ reason: "NoDraft" });
          }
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
            attendees: [
              ...new Set(attendees.map((line) => parseAddress(line).email)),
            ],
            conference: true,
          });
        }).pipe(
          Effect.withSpan("ConfirmMeeting.confirm"),
          Effect.annotateLogs({ draftId })
        ),
    });
  })
);
