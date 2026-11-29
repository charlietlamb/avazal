import { Context, Effect, Layer } from "effect";
import type { RefreshHome } from "../../domain/jobs";

export class AssistantHome extends Context.Tag("@avazal/ambient/AssistantHome")<
  AssistantHome,
  { readonly refresh: (job: RefreshHome) => Effect.Effect<void> }
>() {}

export const AssistantHomeNoop = Layer.succeed(
  AssistantHome,
  AssistantHome.of({
    refresh: () => Effect.void.pipe(Effect.withSpan("AssistantHome.refresh")),
  })
);
