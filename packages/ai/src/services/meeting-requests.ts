import { Proposals } from "@avazal/scheduling/proposals";
import type {
  Acceptance,
  MeetingRequest,
  ProposedSlots,
} from "@avazal/schema/meeting";
import type { TimeZone } from "@avazal/schema/scheduling";
import { Effect, Option } from "effect";
import {
  isConfident,
  isMeetingThread,
  meetingPrompt,
} from "../domain/meeting-request";
import type { PromptMessage } from "../domain/prompt-thread";
import type { DraftContext } from "../repositories/draft-context";
import { DraftModel } from "./draft-model";

export const extractMeetingRequest = Effect.fn(
  "DraftReply.extractMeetingRequest"
)(function* (input: {
  readonly thread: readonly PromptMessage[];
  readonly timeZone: string;
  readonly today: Date;
}) {
  if (!isMeetingThread(input.thread)) {
    return Option.none<MeetingRequest>();
  }
  const model = yield* DraftModel;
  return yield* model.extractMeeting(meetingPrompt(input)).pipe(
    Effect.map(Option.liftPredicate(isConfident)),
    Effect.catchAll((error) =>
      Effect.logWarning("meeting request extraction failed").pipe(
        Effect.annotateLogs({ error: error._tag, reason: error.reason }),
        Effect.as(Option.none<MeetingRequest>())
      )
    )
  );
});

const requestFor = (
  context: DraftContext,
  thread: readonly PromptMessage[],
  timeZone: TimeZone,
  today: Date,
  acceptance: Option.Option<Acceptance>
) => {
  const answer = Option.getOrUndefined(acceptance);
  if (answer?._tag === "Accepted" || answer?._tag === "Declined") {
    return Effect.succeed(Option.none<MeetingRequest>());
  }
  if (answer?._tag === "CounterProposed") {
    return Effect.succeed(Option.some(answer.request));
  }
  return context.draft?.proposedSlots
    ? Effect.succeed(Option.some(context.draft.proposedSlots.request))
    : extractMeetingRequest({ thread, timeZone, today });
};

export const proposeTimes = (
  context: DraftContext,
  thread: readonly PromptMessage[],
  timeZone: TimeZone,
  today: Date,
  acceptance: Option.Option<Acceptance>
) =>
  Effect.gen(function* () {
    const meeting = yield* requestFor(
      context,
      thread,
      timeZone,
      today,
      acceptance
    );
    if (Option.isNone(meeting)) {
      return Option.none<ProposedSlots>();
    }
    const request = meeting.value;
    const proposed = yield* (yield* Proposals).propose(
      context.userId,
      request,
      timeZone
    );
    return Option.orElseSome(proposed, () => ({
      request,
      slots: [],
      taken: [],
      computedAt: today,
    }));
  });
