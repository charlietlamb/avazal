import { MeetingRequest, SlotReply } from "@avazal/schema/calendar/meeting";
import { Draft } from "@avazal/schema/mail/ai";
import { Effect, Layer, Schema } from "effect";
import type { DraftPrompt } from "../../domain/prompts/prompt";
import {
  type DraftGeneration,
  DraftMalformed,
  DraftModel,
  type DraftModelError,
  DraftModelFailed,
} from "./draft-model";

const SCRIPTED_DRAFT_MODEL = "draft-scripted";

export type ScriptedOutput =
  | { readonly _tag: "Object"; readonly value: unknown }
  | { readonly _tag: "Unavailable"; readonly reason: string };

const decodeDraft = Schema.decodeUnknown(Draft);
const decodeMeeting = Schema.decodeUnknown(MeetingRequest);
const decodeSlotReply = Schema.decodeUnknown(SlotReply);

const NO_ACCEPTANCE: ScriptedOutput = {
  _tag: "Unavailable",
  reason: "no acceptance scripted",
};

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
  const acceptances: ScriptedOutput[] = [];
  const acceptancePrompts: DraftPrompt[] = [];

  const layer = Layer.succeed(
    DraftModel,
    DraftModel.of({
      classifyAcceptance: (prompt) =>
        Effect.suspend(() => {
          acceptancePrompts.push(prompt);
          return decodeOutput(
            acceptances.shift() ?? NO_ACCEPTANCE,
            decodeSlotReply
          );
        }).pipe(Effect.withSpan("DraftModel.classifyAcceptance")),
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
    scriptAcceptance: (...outputs: readonly ScriptedOutput[]) => {
      acceptances.push(...outputs);
    },
    acceptancePrompts: () => [...acceptancePrompts],
    prompts: () => [...prompts],
    meetingPrompts: () => [...meetingPrompts],
    reset: () => {
      queued.length = 0;
      prompts.length = 0;
      meetings.length = 0;
      meetingPrompts.length = 0;
      acceptances.length = 0;
      acceptancePrompts.length = 0;
    },
  };
};
