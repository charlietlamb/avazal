import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentArtifact } from "@avazal/db/schema";
import {
  ArtifactId,
  type ArtifactInput,
  type ArtifactItem,
  type ArtifactSaved,
} from "@avazal/schema/agents/runs/artifacts";
import { profilePhotoDimensions } from "@avazal/schema/chat/profile-photo";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { viewableUrl } from "@avazal/schema/refs/parsers/avazal";
import { and, eq, inArray } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Encoding,
  Layer,
  Option,
} from "effect";
import { ArtifactContent } from "../repositories/artifact-content";
import type { RunRow } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import { SealedArtifacts } from "../repositories/sealed-rows";

export type ArtifactRow = Omit<
  typeof agentArtifact.$inferSelect,
  "title" | "items"
> & {
  readonly title: string;
  readonly items: readonly ArtifactItem[];
};

export interface ArtifactBody {
  readonly bytes: Uint8Array;
  readonly item: ArtifactItem;
}

export class Artifacts extends Context.Tag("@avazal/agents/Artifacts")<
  Artifacts,
  {
    readonly save: (
      run: Pick<RunRow, "id" | "organizationId" | "source">,
      input: ArtifactInput
    ) => Effect.Effect<ArtifactSaved>;
    readonly rows: (
      viewer: Member,
      ids: readonly ArtifactId[]
    ) => Effect.Effect<readonly ArtifactRow[]>;
    readonly body: (
      viewer: Member,
      id: ArtifactId,
      index: number
    ) => Effect.Effect<Option.Option<ArtifactBody>>;
  }
>() {}

const newArtifactId = makeBrandedId(ArtifactId, "aart");

const bytesOf = (data: string) =>
  Encoding.decodeBase64(data).pipe(Effect.orDie);

const threadOf = (source: RunRow["source"]) =>
  source._tag === "ChatThread"
    ? {
        conversationId: source.conversationId,
        threadRootId: source.threadRootId,
      }
    : { conversationId: null, threadRootId: null };

export const ArtifactsLive = Layer.effect(
  Artifacts,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const content = yield* ArtifactContent;
    const runs = yield* RunStore;

    const save = Effect.fn("Artifacts.save")(function* (
      run: Pick<RunRow, "id" | "organizationId" | "source">,
      input: ArtifactInput
    ) {
      const id = yield* newArtifactId;
      const files = yield* Effect.forEach(input.files, (file) =>
        Effect.map(bytesOf(file.data), (bytes) => ({ file, bytes }))
      );
      yield* Effect.forEach(
        files,
        ({ bytes }, index) =>
          content.put({ id, index, organizationId: run.organizationId }, bytes),
        { concurrency: 4, discard: true }
      );
      const items = files.map(({ file, bytes }) => ({
        name: file.name,
        mimeType: file.mimeType,
        size: bytes.byteLength,
        ...profilePhotoDimensions(bytes, file.mimeType),
      }));
      const rows = yield* sealed.seal(SealedArtifacts, [
        {
          id,
          organizationId: run.organizationId,
          runId: run.id,
          ...threadOf(run.source),
          kind: input.kind,
          title: input.title,
          items,
          createdAt: new Date(yield* Clock.currentTimeMillis),
        },
      ]);
      yield* Effect.promise(() => db.insert(agentArtifact).values(rows));
      yield* runs.append(run, [
        {
          event: {
            _tag: "Artifact",
            artifactId: id,
            kind: input.kind,
            title: input.title,
            items,
          },
          key: `artifact:${id}`,
        },
      ]);
      return { id, url: viewableUrl(run.organizationId, id) };
    });

    const rows = (viewer: Member, ids: readonly ArtifactId[]) =>
      ids.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select()
              .from(agentArtifact)
              .where(
                and(
                  eq(agentArtifact.organizationId, viewer.organizationId),
                  inArray(agentArtifact.id, [...ids])
                )
              )
          ).pipe(
            Effect.flatMap((found) => sealed.open(SealedArtifacts, found)),
            Effect.withSpan("Artifacts.rows")
          );

    const body = (viewer: Member, id: ArtifactId, index: number) =>
      rows(viewer, [id]).pipe(
        Effect.map((found) =>
          Option.flatMap(Arr.head(found), (row) =>
            Option.map(Arr.get(row.items, index), (item) => ({ row, item }))
          )
        ),
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeedNone,
            onSome: ({ row, item }) =>
              Effect.map(
                content.get({ id, index, organizationId: row.organizationId }),
                (bytes) => Option.some({ bytes, item })
              ),
          })
        ),
        Effect.withSpan("Artifacts.body")
      );

    return Artifacts.of({ save, rows, body });
  })
);
