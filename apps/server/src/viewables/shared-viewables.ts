import {
  type ArtifactBody,
  Artifacts,
} from "@avazal/agents/services/artifacts";
import type { FileBody } from "@avazal/chat/ports/chat-provider-types";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { Database } from "@avazal/db/client";
import { organization, user } from "@avazal/db/schema";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import type {
  SharedDocument,
  SharedViewable,
  ShareToken,
} from "@avazal/schema/refs/viewable-share";
import { canvasImageFileIds } from "@avazal/slack/canvas/canvas-images";
import { eq } from "drizzle-orm";
import { Array as Arr, Cause, Context, Effect, Layer, Option } from "effect";
import { publicSource, sharedFields } from "./shared-fields";
import { type SharedObject, ViewableSharing } from "./viewable-sharing";

type Shared<A> = Effect.Effect<A, Cause.NoSuchElementException>;

export class SharedViewables extends Context.Tag(
  "@avazal/server/SharedViewables"
)<
  SharedViewables,
  {
    readonly viewable: (token: ShareToken) => Shared<SharedDocument>;
    readonly item: (token: ShareToken, index: number) => Shared<ArtifactBody>;
    readonly image: (
      token: ShareToken,
      fileId: ExternalId,
      variant: "thumb" | "full"
    ) => Shared<FileBody>;
  }
>() {}

const placed = <A extends { readonly conversationId: unknown }>(summary: A) =>
  Option.fromNullable(summary.conversationId).pipe(
    Option.map((conversationId) => ({
      ...summary,
      conversationId: conversationId as NonNullable<A["conversationId"]>,
    }))
  );

const IMAGE_TYPE = /^image\//;

export const SharedViewablesLive = Layer.effect(
  SharedViewables,
  Effect.gen(function* () {
    const db = yield* Database;
    const sharing = yield* ViewableSharing;
    const surfaces = yield* ChatSurfaces;
    const artifacts = yield* Artifacts;

    const first = <A>(rows: Promise<readonly A[]>) =>
      Effect.map(
        Effect.promise(() => rows),
        (found) => Option.getOrNull(Arr.head(found))
      );

    const workspaceName = (organizationId: string) =>
      first(
        db
          .select({ name: organization.name })
          .from(organization)
          .where(eq(organization.id, organizationId))
      ).pipe(Effect.map((found) => found?.name ?? "Workspace"));

    const userName = (userId: string) =>
      first(
        db.select({ name: user.name }).from(user).where(eq(user.id, userId))
      ).pipe(Effect.map((found) => found?.name ?? null));

    const canvas = ({ viewer, summary }: SharedObject<SummaryOf<"File">>) =>
      placed(summary).pipe(
        Effect.flatMap((file) =>
          surfaces.canvas(viewer, file.conversationId, file.fileId)
        ),
        Effect.map(
          ({ html }): SharedViewable => ({
            _tag: "Canvas",
            title: summary.title,
            html,
          })
        )
      );

    const list = ({ viewer, summary }: SharedObject<SummaryOf<"List">>) =>
      Effect.gen(function* () {
        const placedList = yield* placed(summary);
        const source = yield* surfaces.tasks(
          viewer,
          placedList.conversationId,
          placedList.fileId
        );
        const item = summary.item;
        if (item === null) {
          return {
            _tag: "List",
            title: summary.title,
            source: publicSource(source),
          } satisfies SharedViewable;
        }
        const task = yield* Arr.findFirst(
          source.tasks,
          (found) => found.id === item
        );
        return {
          _tag: "Todo",
          title: summary.itemTitle ?? summary.title,
          done: summary.itemDone ?? false,
          fields: sharedFields(source, task),
        } satisfies SharedViewable;
      });

    const contentOf = (shared: SharedObject) => {
      const { summary, viewer } = shared;
      switch (summary._tag) {
        case "Artifact":
          return Effect.succeed<SharedViewable>({
            _tag: "Artifact",
            title: summary.title,
            kind: summary.kind,
            items: summary.items,
          });
        case "File":
          return canvas({ viewer, summary });
        case "List":
          return list({ viewer, summary });
        default:
          return Effect.fail(new Cause.NoSuchElementException());
      }
    };

    const authorOf = ({ summary, viewer }: SharedObject) =>
      summary._tag === "Artifact"
        ? Effect.flatMap(artifacts.rows(viewer, [summary.id]), (rows) =>
            userName(rows[0]?.ownerId ?? viewer.userId)
          )
        : userName(viewer.userId);

    const updatedOf = ({ summary }: SharedObject) => {
      switch (summary._tag) {
        case "Artifact":
          return summary.createdAt;
        case "File":
        case "List":
          return summary.editedAt ?? null;
        default:
          return null;
      }
    };

    const viewable = (token: ShareToken) =>
      sharing.open(token).pipe(
        Effect.flatMap((shared) =>
          Effect.all({
            content: contentOf(shared),
            workspace: workspaceName(shared.viewer.organizationId),
            author: authorOf(shared),
          }).pipe(
            Effect.map(
              (document): SharedDocument => ({
                ...document,
                updatedAt: updatedOf(shared),
              })
            ),
            Effect.catchAll(() => new Cause.NoSuchElementException())
          )
        ),
        Effect.withSpan("SharedViewables.viewable")
      );

    const item = (token: ShareToken, index: number) =>
      sharing.open(token).pipe(
        Effect.flatMap(({ viewer, summary }) =>
          summary._tag === "Artifact"
            ? artifacts.body(viewer, summary.id, index).pipe(Effect.flatten)
            : new Cause.NoSuchElementException()
        ),
        Effect.withSpan("SharedViewables.item")
      );

    /* Only images the shared canvas itself shows, and only as images. */
    const image = (
      token: ShareToken,
      fileId: ExternalId,
      variant: "thumb" | "full"
    ) =>
      Effect.gen(function* () {
        const shared = yield* sharing.open(token);
        const { summary, viewer } = shared;
        if (summary._tag !== "File") {
          return yield* new Cause.NoSuchElementException();
        }
        const { html } = yield* canvas({ viewer, summary }).pipe(
          Effect.flatMap((content) =>
            content._tag === "Canvas"
              ? Effect.succeed(content)
              : new Cause.NoSuchElementException()
          )
        );
        if (!canvasImageFileIds(html).has(fileId)) {
          return yield* new Cause.NoSuchElementException();
        }
        const body = yield* surfaces.fileBody(
          viewer,
          summary.workspaceId,
          fileId,
          variant,
          {}
        );
        if (!IMAGE_TYPE.test(body.contentType ?? "")) {
          return yield* new Cause.NoSuchElementException();
        }
        return body;
      }).pipe(
        Effect.catchAll(() => new Cause.NoSuchElementException()),
        Effect.withSpan("SharedViewables.image"),
        Effect.annotateLogs({ fileId, variant })
      );

    return SharedViewables.of({ viewable, item, image });
  })
);
