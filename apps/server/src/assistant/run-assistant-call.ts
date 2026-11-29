import type { RunAssistantCall } from "@avazal/ambient/domain/jobs";
import { Context, Effect, Layer } from "effect";

export class AssistantCalls extends Context.Tag(
  "@avazal/server/AssistantCalls"
)<
  AssistantCalls,
  { readonly run: (job: RunAssistantCall) => Effect.Effect<void> }
>() {}

export const AssistantCallsNoop = Layer.succeed(
  AssistantCalls,
  AssistantCalls.of({
    run: () => Effect.void.pipe(Effect.withSpan("AssistantCalls.run")),
  })
);
