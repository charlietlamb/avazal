import { ChatReads } from "@avazal/chat/chat-reads";
import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";

export const connections = Effect.gen(function* () {
  return yield* (yield* ChatReads).workspaces(yield* CurrentMember);
});

export const ownConnection = (
  matches: (connection: WorkspaceConnection) => boolean
) =>
  Effect.flatMap(connections, (all) =>
    Option.match(Option.fromNullable(all.find(matches)), {
      onNone: () => Effect.fail(new HttpApiError.NotFound()),
      onSome: Effect.succeed,
    })
  );
