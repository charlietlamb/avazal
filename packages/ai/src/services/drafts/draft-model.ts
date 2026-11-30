import { optionalString } from "@avazal/config";
import { MeetingRequest, SlotReply } from "@avazal/schema/calendar/meeting";
import { Draft } from "@avazal/schema/mail/ai";
import { LanguageModel } from "@effect/ai";
import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "@effect/platform";
import {
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import type { DraftPrompt } from "../../domain/prompts/prompt";

const DEFAULT_DRAFT_MODEL = "claude-haiku-5-5";
const DRAFT_TIMEOUT = Duration.seconds(60);

export class DraftMalformed extends Schema.TaggedError<DraftMalformed>()(
  "DraftMalformed",
  { model: Schema.String, reason: Schema.String }
) {}

export class DraftModelFailed extends Schema.TaggedError<DraftModelFailed>()(
  "DraftModelFailed",
  { reason: Schema.String }
) {}

export type DraftModelError = DraftMalformed | DraftModelFailed;

export interface DraftUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface DraftGeneration {
  readonly draft: Draft;
  readonly model: string;
  readonly usage: DraftUsage;
}

export const ModelTask = Schema.Literal("tracking_reply", "describe");
export type ModelTask = typeof ModelTask.Type;

const TASK_MODEL_KEYS: Readonly<Record<ModelTask, string>> = {
  describe: "AI_MODEL_DESCRIBE",
  tracking_reply: "AI_MODEL_TRACKING_REPLY",
};

export interface ObjectRequest<A, I extends Record<string, unknown>> {
  readonly name: string;
  readonly prompt: DraftPrompt;
  readonly schema: Schema.Schema<A, I>;
  readonly task: ModelTask;
}

export interface DraftModelShape {
  readonly classifyAcceptance: (
    prompt: DraftPrompt
  ) => Effect.Effect<SlotReply, DraftModelError>;
  readonly extractMeeting: (
    prompt: DraftPrompt
  ) => Effect.Effect<MeetingRequest, DraftModelError>;
  readonly generate: (
    prompt: DraftPrompt
  ) => Effect.Effect<DraftGeneration, DraftModelError>;
  readonly object: <A, I extends Record<string, unknown>>(
    request: ObjectRequest<A, I>
  ) => Effect.Effect<A, DraftModelError>;
}

export class DraftModel extends Context.Tag("@avazal/ai/DraftModel")<
  DraftModel,
  DraftModelShape
>() {}

const withWorkspace =
  (workspaceId: Option.Option<string>) => (client: HttpClient.HttpClient) =>
    Option.match(workspaceId, {
      onNone: () => client,
      onSome: (id) =>
        HttpClient.mapRequest(
          client,
          HttpClientRequest.setHeader("anthropic-workspace-id", id)
        ),
    });

const AnthropicLive = Layer.unwrapEffect(
  Effect.map(optionalString("ANTHROPIC_WORKSPACE_ID"), (id) =>
    AnthropicClient.layerConfig({
      apiKey: Config.redacted("ANTHROPIC_API_KEY"),
      apiUrl: Config.string("ANTHROPIC_API_URL").pipe(
        Config.withDefault("https://api.anthropic.com")
      ),
      transformClient: withWorkspace(id),
    })
  )
).pipe(Layer.provide(FetchHttpClient.layer));

const makeDraftModel = Effect.gen(function* () {
  const model = yield* Config.string("AI_DRAFT_MODEL").pipe(
    Config.withDefault(DEFAULT_DRAFT_MODEL)
  );
  const language = yield* AnthropicLanguageModel.make({ model });
  const taskModelOf = (task: ModelTask) =>
    Effect.gen(function* () {
      const taskModel = yield* Config.string(TASK_MODEL_KEYS[task]).pipe(
        Config.withDefault(model)
      );
      return {
        language:
          taskModel === model
            ? language
            : yield* AnthropicLanguageModel.make({ model: taskModel }),
        model: taskModel,
      };
    });
  const tasks = yield* Effect.all({
    describe: taskModelOf("describe"),
    tracking_reply: taskModelOf("tracking_reply"),
  });

  const structured = <A, I extends Record<string, unknown>>(
    prompt: DraftPrompt,
    schema: Schema.Schema<A, I>,
    objectName: string,
    using: {
      readonly language: LanguageModel.Service;
      readonly model: string;
    } = { language, model }
  ) =>
    LanguageModel.generateObject({
      prompt: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      schema,
      objectName,
    }).pipe(
      Effect.provideService(LanguageModel.LanguageModel, using.language),
      Effect.mapError(
        (error): DraftModelError =>
          error._tag === "MalformedOutput"
            ? new DraftMalformed({
                model: using.model,
                reason: error.description ?? "malformed output",
              })
            : new DraftModelFailed({
                reason: `${error._tag}: ${error.message}`,
              })
      ),
      Effect.timeoutFail({
        duration: DRAFT_TIMEOUT,
        onTimeout: () =>
          new DraftModelFailed({
            reason: `timed out after ${Duration.format(DRAFT_TIMEOUT)}`,
          }),
      }),
      Effect.annotateLogs({ model: using.model })
    );

  const generate = (prompt: DraftPrompt) =>
    structured(prompt, Draft, "draft").pipe(
      Effect.map(
        (response): DraftGeneration => ({
          draft: response.value,
          model,
          usage: {
            inputTokens: response.usage.inputTokens ?? 0,
            outputTokens: response.usage.outputTokens ?? 0,
          },
        })
      ),
      Effect.withSpan("DraftModel.generate")
    );

  const extractMeeting = (prompt: DraftPrompt) =>
    structured(prompt, MeetingRequest, "meeting_request").pipe(
      Effect.map((response) => response.value),
      Effect.withSpan("DraftModel.extractMeeting")
    );

  const classifyAcceptance = (prompt: DraftPrompt) =>
    structured(prompt, SlotReply, "slot_reply").pipe(
      Effect.map((response) => response.value),
      Effect.withSpan("DraftModel.classifyAcceptance")
    );

  const object = <A, I extends Record<string, unknown>>(
    request: ObjectRequest<A, I>
  ) =>
    structured(
      request.prompt,
      request.schema,
      request.name,
      tasks[request.task]
    ).pipe(
      Effect.map((response) => response.value),
      Effect.withSpan("DraftModel.object", {
        attributes: { task: request.task, name: request.name },
      })
    );

  return DraftModel.of({
    classifyAcceptance,
    extractMeeting,
    generate,
    object,
  });
});

export const DraftModelLive = Layer.effect(DraftModel, makeDraftModel).pipe(
  Layer.provide(AnthropicLive)
);
