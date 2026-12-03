import { Database } from "@avazal/db/client";
import { githubDelivery, githubInstallation } from "@avazal/db/schema";
import { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";

export interface DeliveredEvent {
  readonly event: GithubEvent;
  readonly organizationId: string;
}

export interface GithubEventsShape {
  readonly of: (
    deliveryId: string
  ) => Effect.Effect<Option.Option<DeliveredEvent>>;
}

export class GithubEvents extends Context.Tag("@avazal/ambient/GithubEvents")<
  GithubEvents,
  GithubEventsShape
>() {}

const decodeFacts = Schema.decodeUnknownOption(
  Schema.Struct({ trigger: GithubEvent })
);

export const GithubEventsLive = Layer.effect(
  GithubEvents,
  Effect.map(Database, (db) =>
    GithubEvents.of({
      of: Effect.fn("GithubEvents.of")(function* (deliveryId: string) {
        const [row] = yield* Effect.promise(() =>
          db
            .select({
              facts: githubDelivery.facts,
              organizationId: githubInstallation.organizationId,
              repositoryIds: githubInstallation.repositoryIds,
            })
            .from(githubDelivery)
            .innerJoin(
              githubInstallation,
              eq(githubDelivery.installationId, githubInstallation.id)
            )
            .where(eq(githubDelivery.id, deliveryId))
            .limit(1)
        );
        if (row === undefined) {
          return Option.none();
        }
        return Option.flatMap(decodeFacts(row.facts), ({ trigger }) =>
          row.repositoryIds.includes(trigger.repositoryId)
            ? Option.some({
                event: trigger,
                organizationId: row.organizationId,
              })
            : Option.none()
        );
      }),
    })
  )
);
