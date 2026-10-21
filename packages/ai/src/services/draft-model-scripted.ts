import { Draft } from "@avazal/schema/mail-ai";
import { MeetingRequest } from "@avazal/schema/meeting";
import { Effect, Layer, Schema } from "effect";
import type { DraftPrompt } from "../domain/prompt";
import {
  type DraftGeneration,
  DraftMalformed,
  DraftModel,
  type DraftModelError,
  DraftModelFailed,
} from "./draft-model";

export const SCRIPTED_DRAFT_MODEL = "draft-scripted";

export type ScriptedOutput =
  | { readonly _tag: "Object"; readonly value: unknown }
  | { readonly _tag: "Unavailable"; readonly reason: string };

const decodeDraft = Schema.decodeUnknown(Draft);
const decodeMeeting = Schema.decodeUnknown(MeetingRequest);

const NO_MEETING: ScriptedOutput = {
  _tag: "Unavailable",
  reason: "no meeting scripted",
};

const decodeOutput = <A>(
  output: ScriptedOutput,
  decode: (value: unknown) => Effect.Effect<A, { readonly message: string }>
): Effect.Effect<A, DraftModelError> =>
  output._tag === "Unavailable"
    ? Effect.fail(new DraftModelFailed({ reason: output.reason }))
    : decode(output.value).pipe(
        Effect.mapError(
          (error) =>
            new DraftMalformed({
              model: SCRIPTED_DRAFT_MODEL,
              reason: error.message,
            })
        )
      );

const usageOf = (prompt: DraftPrompt) => ({
  inputTokens: Math.ceil((prompt.system.length + prompt.user.length) / 4),
  outputTokens: 40,
});

const answer = (
  output: ScriptedOutput,
  prompt: DraftPrompt
): Effect.Effect<DraftGeneration, DraftModelError> =>
  decodeOutput(output, decodeDraft).pipe(
    Effect.map((draft) => ({
      draft,
      model: SCRIPTED_DRAFT_MODEL,
      usage: usageOf(prompt),
    }))
  );

export const makeDraftModelScripted = (
  fallback: (prompt: DraftPrompt) => ScriptedOutput
) => {
  const queued: ScriptedOutput[] = [];
  const prompts: DraftPrompt[] = [];
  const meetings: ScriptedOutput[] = [];
  const meetingPrompts: DraftPrompt[] = [];

  const layer = Layer.succeed(
    DraftModel,
    DraftModel.of({
      extractMeeting: (prompt) =>
        Effect.suspend(() => {
          meetingPrompts.push(prompt);
          return decodeOutput(meetings.shift() ?? NO_MEETING, decodeMeeting);
        }).pipe(Effect.withSpan("DraftModel.extractMeeting")),
      generate: (prompt) =>
        Effect.suspend(() => {
          prompts.push(prompt);
          return answer(queued.shift() ?? fallback(prompt), prompt);
        }).pipe(Effect.withSpan("DraftModel.generate")),
    })
  );

  return {
    layer,
    script: (...outputs: readonly ScriptedOutput[]) => {
      queued.push(...outputs);
    },
    scriptMeeting: (...outputs: readonly ScriptedOutput[]) => {
      meetings.push(...outputs);
    },
    prompts: () => [...prompts],
    meetingPrompts: () => [...meetingPrompts],
    reset: () => {
      queued.length = 0;
      prompts.length = 0;
      meetings.length = 0;
      meetingPrompts.length = 0;
    },
  };
};
