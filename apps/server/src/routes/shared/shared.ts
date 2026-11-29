import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { SharedViewer } from "@avazal/schema/shared/api";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Layer, Option } from "effect";

export const SharedViewerLive = Layer.succeed(
  SharedViewer,
  Effect.succeed(Option.none())
);

const notFound = (span: string) =>
  Effect.fail(new HttpApiError.NotFound()).pipe(Effect.withSpan(span));

export const SharedApiLive = HttpApiBuilder.group(
  AvazalApi,
  "shared",
  (handlers) =>
    handlers
      .handle("resolve", () =>
        Effect.succeed({ state: "gone" as const }).pipe(
          Effect.withSpan("SharedApi.resolve")
        )
      )
      .handle("tasks", () => notFound("SharedApi.tasks"))
      .handle("createTask", () => notFound("SharedApi.createTask"))
      .handle("updateTask", () => notFound("SharedApi.updateTask"))
);
