import { Headers } from "@effect/platform";
import { Effect, Redacted } from "effect";
import { Door } from "../../../src/intake/door";
import { MapJob } from "../../../src/intake/map-job";
import { signLinear } from "../../../src/intake/schemes/linear";
import { AskId, OrganizationId } from "../../../src/schema/ids";
import { InboxStore } from "../../../src/inbox/inbox-store";
import { LinkStore } from "../../../src/links/store/link-store";
import { makeLinearDoor } from "../../../src/sources/linear/install/linear-door";
import { WorkDeriver } from "../../../src/work/work-deriver";
import { signedGithub } from "../../support/test-github";
import { nowMillis } from "../../support/test-intake";
import { linkUp } from "../../support/test-linker";
import { assertLinks, identify } from "../../support/test-links";
import { deliver, type Workspace } from "../../support/test-slack";
import { cast } from "../org/cast";
import { accounts, actorOf, asPerson } from "./actors";
import { settleAsks } from "./ask-services";
import type { ScenarioServices } from "./scenario-layer";
import type { Transport } from "./transport";

const LINEAR_SECRET = "linear-webhook-secret-for-scenarios";

const encoder = new TextEncoder();

const drainAll: Effect.Effect<void, never, MapJob> = Effect.flatMap(
  MapJob,
  (job) => job.runOnce
).pipe(
  Effect.orDie,
  Effect.flatMap((mapped) => (mapped === 0 ? Effect.void : drainAll))
);

interface LocalOrg {
  readonly github: string;
  readonly id: string;
  readonly workspace: Workspace;
}

export const localTransport = ({ id, github, workspace }: LocalOrg) =>
  Effect.gen(function* () {
    const context = yield* Effect.context<ScenarioServices>();
    const linearDoor = yield* makeLinearDoor(Redacted.make(LINEAR_SECRET));
    const run = <A, E>(effect: Effect.Effect<A, E, ScenarioServices>) =>
      effect.pipe(
        Effect.zipLeft(drainAll),
        Effect.asVoid,
        Effect.orDie,
        Effect.provide(context)
      );
    return {
      slack: (event) =>
        run(
          Effect.flatMap(nowMillis, (now) =>
            deliver(workspace, event, { nowMillis: now })
          )
        ),
      github: (event, body, guid) =>
        run(
          Effect.flatMap(Door, (door) =>
            door.receive(github, signedGithub(event, body, guid))
          )
        ),
      linear: (body, delivery) => {
        const bytes = encoder.encode(JSON.stringify(body));
        return run(
          linearDoor({
            body: bytes,
            headers: Headers.fromInput({
              "linear-delivery": delivery,
              "linear-signature": signLinear(LINEAR_SECRET, bytes),
            }),
          })
        );
      },
      confirm: (members) =>
        run(
          identify(
            id,
            members.flatMap((who) =>
              accounts.map((account) => ({
                op: "assert" as const,
                method: "admin",
                actor: actorOf(workspace, who, account),
                personId: cast[who].person,
                tier: "confirmed" as const,
                confidence: 1,
                decidedBy: cast.charlie.person,
              }))
            )
          )
        ),
      decide: ({ decidedBy, ...link }) =>
        run(
          assertLinks(id, [
            { ...link, method: "decision", confidence: 1, decidedBy },
          ])
        ),
      links: (ask) =>
        Effect.gen(function* () {
          const inbox = yield* InboxStore;
          const store = yield* LinkStore;
          const { thread } = yield* inbox.get(AskId.make(ask));
          const found = yield* Effect.forEach(thread, (event) =>
            store.eventLinks(event.id)
          );
          return found.flat();
        }).pipe(asPerson(id, "charlie"), Effect.orDie, Effect.provide(context)),
      settle: run(
        Effect.gen(function* () {
          yield* drainAll;
          yield* linkUp(id);
          yield* Effect.flatMap(WorkDeriver, (deriver) =>
            deriver.derive(OrganizationId.make(id), 0)
          );
          yield* settleAsks(id);
        })
      ),
    } satisfies Transport;
  });
