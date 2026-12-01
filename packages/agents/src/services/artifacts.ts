import {
  ArtifactId,
  type ArtifactInput,
  type ArtifactItem,
  type ArtifactVisibility,
} from "@avazal/schema/agents/runs/artifacts";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { profilePhotoDimensions } from "@avazal/schema/chat/profile-photo";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member, UserId } from "@avazal/schema/principal";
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
import { type ArtifactRow, ArtifactRows } from "../repositories/artifact-rows";
import type { RunRow } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";

export interface ArtifactBody {
  readonly bytes: Uint8Array;
  readonly item: ArtifactItem;
}

export class Artifacts extends Context.Tag("@avazal/agents/Artifacts")<
  Artifacts,
  {
    readonly save: (
      run: Pick<RunRow, "id" | "organizationId" | "requesterUserId" | "source">,
      input: ArtifactInput
    ) => Effect.Effect<ArtifactRow>;
    readonly rows: (
      viewer: Member,
      ids: readonly ArtifactId[]
    ) => Effect.Effect<readonly ArtifactRow[]>;
    readonly recent: (
      viewer: Member,
      runId?: AgentRunId
    ) => Effect.Effect<readonly ArtifactRow[]>;
    readonly body: (
      viewer: Member,
      id: ArtifactId,
      index: number
    ) => Effect.Effect<Option.Option<ArtifactBody>>;
    readonly setVisibility: (
      viewer: Member,
      id: ArtifactId,
      visibility: ArtifactVisibility
    ) => Effect.Effect<boolean>;
  }
>() {}

const newArtifactId = makeBrandedId(ArtifactId, "aart");

const RECENT_LIMIT = 500;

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
    const store = yield* ArtifactRows;
    const content = yield* ArtifactContent;
    const runs = yield* RunStore;

    const save = Effect.fn("Artifacts.save")(function* (
      run: Pick<RunRow, "id" | "organizationId" | "requesterUserId" | "source">,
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
      const row: ArtifactRow = {
        id,
        organizationId: run.organizationId,
        runId: run.id,
        ownerId: run.requesterUserId as UserId,
        visibility: "private",
        ...threadOf(run.source),
        kind: input.kind,
        title: input.title,
        items,
        createdAt: new Date(yield* Clock.currentTimeMillis),
      };
      yield* store.insert(row);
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
      return row;
    });

    const rows = (viewer: Member, ids: readonly ArtifactId[]) =>
      store.find(viewer, ids);

    const recent = (viewer: Member, runId?: AgentRunId) =>
      store
        .recent(viewer, runId, RECENT_LIMIT)
        .pipe(Effect.withSpan("Artifacts.recent"));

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

    const setVisibility = (
      viewer: Member,
      id: ArtifactId,
      visibility: ArtifactVisibility
    ) =>
      store
        .setVisibility(viewer, id, visibility)
        .pipe(Effect.withSpan("Artifacts.setVisibility"));

    return Artifacts.of({ save, rows, recent, body, setVisibility });
  })
);
