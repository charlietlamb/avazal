import { Proposals } from "@avazal/scheduling/services/proposals";
import type {
  Acceptance,
  MeetingRequest,
  ProposedSlots,
} from "@avazal/schema/calendar/meeting";
import type { TimeZone } from "@avazal/schema/calendar/scheduling";
import { Effect, Option } from "effect";
import type { PromptMessage } from "../../domain/prompts/prompt-thread";
import {
  isConfident,
  isMeetingThread,
  meetingPrompt,
} from "../../domain/scheduling/meeting-request";
import type { DraftContext } from "../../repositories/drafts/draft-context";
import { DraftModel } from "../drafts/draft-model";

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
