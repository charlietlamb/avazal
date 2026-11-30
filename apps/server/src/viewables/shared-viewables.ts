import {
  type ArtifactBody,
  Artifacts,
} from "@avazal/agents/services/artifacts";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import type {
  SharedViewable,
  ShareToken,
} from "@avazal/schema/refs/viewable-share";
import { Array as Arr, Cause, Context, Effect, Layer, Option } from "effect";
import { sharedFields } from "./shared-fields";
import { type SharedObject, ViewableShares } from "./viewable-shares";

type Shared<A> = Effect.Effect<A, Cause.NoSuchElementException>;

export class SharedViewables extends Context.Tag(
  "@avazal/server/SharedViewables"
)<
  SharedViewables,
  {
    readonly viewable: (token: ShareToken) => Shared<SharedViewable>;
    readonly item: (token: ShareToken, index: number) => Shared<ArtifactBody>;
  }
>() {}

const placed = <A extends { readonly conversationId: unknown }>(summary: A) =>
  Option.fromNullable(summary.conversationId).pipe(
    Option.map((conversationId) => ({
      ...summary,
      conversationId: conversationId as NonNullable<A["conversationId"]>,
    }))
  );

export const SharedViewablesLive = Layer.effect(
  SharedViewables,
  Effect.gen(function* () {
    const shares = yield* ViewableShares;
    const surfaces = yield* ChatSurfaces;
    const artifacts = yield* Artifacts;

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

    const todo = ({ viewer, summary }: SharedObject<SummaryOf<"List">>) =>
      Effect.gen(function* () {
        const list = yield* placed(summary);
        const item = yield* Option.fromNullable(list.item);
        const source = yield* surfaces.tasks(
          viewer,
          list.conversationId,
          list.fileId
        );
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
          return todo({ viewer, summary });
        default:
          return Effect.fail(new Cause.NoSuchElementException());
      }
    };

    const viewable = (token: ShareToken) =>
      shares.open(token).pipe(
        Effect.flatMap((shared) =>
          contentOf(shared).pipe(
            Effect.catchAll(() => new Cause.NoSuchElementException())
          )
        ),
        Effect.withSpan("SharedViewables.viewable")
      );

    const item = (token: ShareToken, index: number) =>
      shares.open(token).pipe(
        Effect.flatMap(({ viewer, summary }) =>
          summary._tag === "Artifact"
            ? artifacts.body(viewer, summary.id, index).pipe(Effect.flatten)
            : new Cause.NoSuchElementException()
        ),
        Effect.withSpan("SharedViewables.item")
      );

    return SharedViewables.of({ viewable, item });
  })
);
