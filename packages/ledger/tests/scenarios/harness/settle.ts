import { Effect } from "effect";
import { MapJob } from "../../../src/intake/map-job";
import { OrganizationId } from "../../../src/schema/ids";
import { WorkDeriver } from "../../../src/work/work-deriver";
import { linkUp } from "../../support/test-linker";
import type { Org } from "./synthetic-org";

const drainAll: Effect.Effect<void, never, MapJob> = Effect.flatMap(
  MapJob,
  (job) => job.runOnce
).pipe(
  Effect.orDie,
  Effect.flatMap((mapped) => (mapped === 0 ? Effect.void : drainAll))
);

export const arrive = <A, E, R>(delivery: Effect.Effect<A, E, R>) =>
  delivery.pipe(Effect.zipLeft(drainAll), Effect.orDie);

export const settle = (org: Org) =>
  Effect.gen(function* () {
    yield* drainAll;
    yield* linkUp(org.id);
    yield* Effect.flatMap(WorkDeriver, (deriver) =>
      deriver.derive(OrganizationId.make(org.id), 0)
    ).pipe(Effect.orDie);
  });
