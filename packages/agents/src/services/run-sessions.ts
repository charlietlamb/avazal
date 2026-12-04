import type { SessionClient } from "@avazal/harnesses/harness";
import { RunReplies } from "@avazal/triggers/runs/run-replies";
import { Effect, Option } from "effect";
import { mirrorClient } from "../harness/mirror/mirror-client";
import { Connections } from "../repositories/connections";
import { accessOf, type RunRow } from "../repositories/run-rows";

export const makeSessionOf = Effect.gen(function* () {
  const connections = yield* Connections;
  const replies = yield* RunReplies;
  return (row: RunRow): Effect.Effect<Option.Option<SessionClient>> => {
    if (accessOf(row) === "mirror") {
      return Effect.succeedSome(mirrorClient(row.id, replies));
    }
    return row.connectionId === null
      ? Effect.succeedNone
      : Effect.map(
          connections.open(row.organizationId, row.connectionId),
          Option.map(({ client }) => client)
        );
  };
});
