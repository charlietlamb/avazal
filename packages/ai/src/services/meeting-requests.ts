import type { MeetingRequest } from "@avazal/schema/meeting";
import { Effect, Option } from "effect";
import {
  isConfident,
  isMeetingThread,
  meetingPrompt,
} from "../domain/meeting-request";
import type { PromptMessage } from "../domain/prompt-thread";
import { DraftModel } from "./draft-model";

export const extractMeetingRequest = Effect.fn("extractMeetingRequest")(
  function* (input: {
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
          Effect.annotateLogs({ reason: error._tag }),
          Effect.as(Option.none<MeetingRequest>())
        )
      )
    );
  }
);
