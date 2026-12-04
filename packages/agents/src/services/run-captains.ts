import { rejected } from "@avazal/harnesses/harness-error";
import type { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import type { Captain } from "@avazal/harnesses/schema/harness";
import type { ConnectionNotFound } from "@avazal/schema/agents/runs/errors";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { Context, Duration, Effect, Layer } from "effect";
import { Connections } from "../repositories/connections";
import { makeStaleWhileRevalidate } from "./stale-while-revalidate";

const CAPTAINS_FRESH = Duration.seconds(30);

const NO_CAPTAINS: readonly Captain[] = [];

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
  Effect.gen(function* () {
    const connections = yield* Connections;
    const known = yield* makeStaleWhileRevalidate<
      readonly Captain[],
      AgentRejected
    >(CAPTAINS_FRESH);
    return RunCaptains.of({
      list: Effect.fn("RunCaptains.list")(function* (
        member: Member,
        connectionId: AgentConnectionId,
        targetId: string
      ) {
        const { client } = yield* connections.resolve(member, connectionId);
        const { captains } = client;
        if (captains === undefined) {
          return NO_CAPTAINS;
        }
        return yield* known.get(
          `${connectionId}:${targetId}`,
          captains(targetId).pipe(Effect.mapError(rejected))
        );
      }),
    });
  })
);
