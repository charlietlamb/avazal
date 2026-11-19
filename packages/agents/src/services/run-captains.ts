import type {
  AgentRejected,
  CredentialNotFound,
} from "@avazal/schema/agents/runs/errors";
import type { Captain } from "@avazal/schema/agents/runs/harness";
import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import { HarnessKeys, rejected } from "../repositories/harness-keys";

export interface RunCaptainsShape {
  readonly list: (
    member: Member,
    credentialId: AgentCredentialId,
    targetId: string
  ) => Effect.Effect<readonly Captain[], CredentialNotFound | AgentRejected>;
}

export class RunCaptains extends Context.Tag("@avazal/agents/RunCaptains")<
  RunCaptains,
  RunCaptainsShape
>() {}

export const RunCaptainsLive = Layer.effect(
  RunCaptains,
  Effect.map(HarnessKeys, (keys) =>
    RunCaptains.of({
      list: Effect.fn("RunCaptains.list")(function* (
        member: Member,
        credentialId: AgentCredentialId,
        targetId: string
      ) {
        const { client } = yield* keys.usable(member, credentialId);
        if (client.captains === undefined) {
          return [];
        }
        return yield* client.captains(targetId).pipe(Effect.mapError(rejected));
      }),
    })
  )
);
