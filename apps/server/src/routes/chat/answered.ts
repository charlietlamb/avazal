import { ChatRejected } from "@avazal/schema/chat-api";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const answeredIn =
  (api: string) =>
  <A, R>(
    name: string,
    effect: Effect.Effect<
      A,
      | { readonly _tag: "WriteNotFound" }
      | { readonly _tag: "Rejected"; readonly reason: string },
      R
    >
  ) =>
    effect.pipe(
      Effect.catchTags({
        WriteNotFound: () => Effect.fail(new HttpApiError.NotFound()),
        Rejected: (error) =>
          Effect.fail(new ChatRejected({ reason: error.reason })),
      }),
      Effect.withSpan(`${api}.${name}`)
    );
