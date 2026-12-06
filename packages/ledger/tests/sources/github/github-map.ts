import { DateTime, Effect, Either, Option } from "effect";
import { SourceId } from "../../../src/schema/ids";
import { githubAdapter } from "../../../src/sources/github/github-adapter";

export const map = (name: string, body: unknown, ownLogin?: string) =>
  Effect.runSync(
    Effect.either(
      githubAdapter(Option.fromNullable(ownLogin)).map(
        {
          body,
          deliveryId: "dlv_1",
          headers: {
            "x-github-event": name,
            "x-github-delivery": "5f0c9f0e-6a64-4a7f-9d2b-0b8f2f7a1c11",
          },
          receivedAt: DateTime.unsafeMake(Date.UTC(2026, 11, 4)),
          sourceId: SourceId.make("src_github"),
        },
        { mapping: undefined }
      )
    )
  );

export const mapped = (name: string, body: unknown, ownLogin?: string) =>
  Either.getOrThrow(map(name, body, ownLogin));
