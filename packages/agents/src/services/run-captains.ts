import type {
  AgentRejected,
  ConnectionNotFound,
} from "@avazal/schema/agents/runs/errors";
import type { Captain } from "@avazal/schema/agents/runs/harness";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import { rejected } from "../harness/harness-error";
import { Connections } from "../repositories/connections";

export interface RunCaptainsShape {
  readonly list: (
    member: Member,
    connectionId: AgentConnectionId,
    targetId: string
  ) => Effect.Effect<readonly Captain[], ConnectionNotFound | AgentRejected>;
}

export class RunCaptains extends Context.Tag("@avazal/agents/RunCaptains")<
  RunCaptains,
  RunCaptainsShape
>() {}

export const RunCaptainsLive = Layer.effect(
  RunCaptains,
  Effect.map(Connections, (connections) =>
    RunCaptains.of({
      list: Effect.fn("RunCaptains.list")(function* (
        member: Member,
        connectionId: AgentConnectionId,
        targetId: string
      ) {
        const { client } = yield* connections.resolve(member, connectionId);
        if (client.captains === undefined) {
          return [];
        }
        return yield* client.captains(targetId).pipe(Effect.mapError(rejected));
      }),
    })
  )
);
