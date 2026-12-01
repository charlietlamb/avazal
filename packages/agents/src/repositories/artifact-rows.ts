import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentArtifact } from "@avazal/db/schema";
import type {
  ArtifactId,
  ArtifactItem,
  ArtifactVisibility,
} from "@avazal/schema/agents/runs/artifacts";
import type { Member } from "@avazal/schema/principal";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SealedArtifacts } from "./sealed-rows";

export type ArtifactRow = Omit<
  typeof agentArtifact.$inferSelect,
  "title" | "items"
> & {
  readonly title: string;
  readonly items: readonly ArtifactItem[];
};

export type ArtifactViewer = Pick<Member, "organizationId" | "userId">;

export class ArtifactRows extends Context.Tag("@avazal/agents/ArtifactRows")<
  ArtifactRows,
  {
    readonly insert: (row: ArtifactRow) => Effect.Effect<void>;
    readonly find: (
      viewer: ArtifactViewer,
      ids: readonly ArtifactId[]
    ) => Effect.Effect<readonly ArtifactRow[]>;
    readonly recent: (
      viewer: ArtifactViewer,
      runId: string | undefined,
      limit: number
    ) => Effect.Effect<readonly ArtifactRow[]>;
    readonly setVisibility: (
      viewer: ArtifactViewer,
      id: ArtifactId,
      visibility: ArtifactVisibility
    ) => Effect.Effect<boolean>;
  }
>() {}

/* Just me rows reach their owner only; every query goes through this. */
export const visibleTo = ({ organizationId, userId }: ArtifactViewer) =>
  and(
    eq(agentArtifact.organizationId, organizationId),
    or(eq(agentArtifact.visibility, "org"), eq(agentArtifact.ownerId, userId))
  );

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
      find: (viewer, ids) =>
        ids.length === 0
          ? Effect.succeed([])
          : Effect.promise(() =>
              db
                .select()
                .from(agentArtifact)
                .where(
                  and(visibleTo(viewer), inArray(agentArtifact.id, [...ids]))
                )
            ).pipe(
              Effect.flatMap((found) => sealed.open(SealedArtifacts, found)),
              Effect.withSpan("ArtifactRows.find")
            ),
      recent: (viewer, runId, limit) =>
        Effect.promise(() =>
          db
            .select()
            .from(agentArtifact)
            .where(
              and(
                visibleTo(viewer),
                runId === undefined ? undefined : eq(agentArtifact.runId, runId)
              )
            )
            .orderBy(desc(agentArtifact.createdAt))
            .limit(limit)
        ).pipe(
          Effect.flatMap((found) => sealed.open(SealedArtifacts, found)),
          Effect.withSpan("ArtifactRows.recent"),
          Effect.annotateLogs({ organizationId: viewer.organizationId, runId })
        ),
      setVisibility: (viewer, id, visibility) =>
        Effect.promise(() =>
          db
            .update(agentArtifact)
            .set({ visibility })
            .where(
              and(
                visibleTo(viewer),
                eq(agentArtifact.id, id),
                visibility === "private"
                  ? eq(agentArtifact.ownerId, viewer.userId)
                  : undefined
              )
            )
            .returning({ id: agentArtifact.id })
        ).pipe(
          Effect.map((updated) => updated.length > 0),
          Effect.withSpan("ArtifactRows.setVisibility"),
          Effect.annotateLogs({ artifactId: id, visibility })
        ),
    });
  })
);
