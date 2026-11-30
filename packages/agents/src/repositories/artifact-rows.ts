import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentArtifact } from "@avazal/db/schema";
import type {
  ArtifactId,
  ArtifactItem,
} from "@avazal/schema/agents/runs/artifacts";
import { and, eq, inArray } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SealedArtifacts } from "./sealed-rows";

export type ArtifactRow = Omit<
  typeof agentArtifact.$inferSelect,
  "title" | "items"
> & {
  readonly title: string;
  readonly items: readonly ArtifactItem[];
};

export class ArtifactRows extends Context.Tag("@avazal/agents/ArtifactRows")<
  ArtifactRows,
  {
    readonly insert: (row: ArtifactRow) => Effect.Effect<void>;
    readonly find: (
      organizationId: string,
      ids: readonly ArtifactId[]
    ) => Effect.Effect<readonly ArtifactRow[]>;
  }
>() {}

export const ArtifactRowsLive = Layer.effect(
  ArtifactRows,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    return ArtifactRows.of({
      insert: (row) =>
        sealed.seal(SealedArtifacts, [row]).pipe(
          Effect.flatMap((rows) =>
            Effect.promise(() => db.insert(agentArtifact).values(rows))
          ),
          Effect.asVoid,
          Effect.withSpan("ArtifactRows.insert")
        ),
      find: (organizationId, ids) =>
        ids.length === 0
          ? Effect.succeed([])
          : Effect.promise(() =>
              db
                .select()
                .from(agentArtifact)
                .where(
                  and(
                    eq(agentArtifact.organizationId, organizationId),
                    inArray(agentArtifact.id, [...ids])
                  )
                )
            ).pipe(
              Effect.flatMap((found) => sealed.open(SealedArtifacts, found)),
              Effect.withSpan("ArtifactRows.find")
            ),
    });
  })
);
