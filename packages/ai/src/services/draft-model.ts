import { Draft } from "@avazal/schema/mail-ai";
import { LanguageModel } from "@effect/ai";
import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "@effect/platform";
import { Config, Context, Effect, Layer, Option, Schema } from "effect";
import type { DraftPrompt } from "../domain/prompt";

export const DEFAULT_DRAFT_MODEL = "claude-haiku-5-5";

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

export interface DraftModelShape {
  readonly generate: (
    prompt: DraftPrompt
  ) => Effect.Effect<DraftGeneration, DraftModelError>;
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
  Effect.map(Config.option(Config.string("ANTHROPIC_WORKSPACE_ID")), (id) =>
    AnthropicClient.layerConfig({
      apiKey: Config.redacted("ANTHROPIC_API_KEY"),
      transformClient: withWorkspace(id),
    })
  )
).pipe(Layer.provide(FetchHttpClient.layer));

const makeDraftModel = Effect.gen(function* () {
  const model = yield* Config.string("AI_DRAFT_MODEL").pipe(
    Config.withDefault(DEFAULT_DRAFT_MODEL)
  );
  const language = yield* AnthropicLanguageModel.make({ model });

  const generate = (prompt: DraftPrompt) =>
    LanguageModel.generateObject({
      prompt: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      schema: Draft,
      objectName: "draft",
    }).pipe(
      Effect.provideService(LanguageModel.LanguageModel, language),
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
      Effect.mapError(
        (error): DraftModelError =>
          error._tag === "MalformedOutput"
            ? new DraftMalformed({
                model,
                reason: error.description ?? "malformed output",
              })
            : new DraftModelFailed({ reason: error._tag })
      ),
      Effect.withSpan("DraftModel.generate"),
      Effect.annotateLogs({ model })
    );

  return DraftModel.of({ generate });
});

export const DraftModelLive = Layer.effect(DraftModel, makeDraftModel).pipe(
  Layer.provide(AnthropicLive)
);
