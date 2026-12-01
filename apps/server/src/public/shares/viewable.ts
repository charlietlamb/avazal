import { Unsupported } from "@avazal/schema/public/errors";
import type { PublicShare } from "@avazal/schema/public/shares";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import {
  sharedPagePath,
  type ViewableKey,
  type ViewableShare,
} from "@avazal/schema/refs/viewable-share";
import { Effect } from "effect";
import { targetOf } from "../target";
import { call } from "../tasks/relay";

const TAKES =
  "a Slack canvas (doc_… or chcv_…/<file>), a Slack List task or an artifact (aart_…)";

const PUBLIC_ORIGIN = new URL(objectUrl("doc_origin")).origin;

const untakable = (id: string) =>
  new Unsupported({
    message: `${id} has no public link. This takes ${TAKES}.`,
  });

const canvasOfDocument = (id: string) =>
  Effect.flatMap(
    call((api) => api.documents.read({ path: { id: id as never } })),
    ({ source }) =>
      source?.provider === "slack"
        ? Effect.succeed(`canvas_${source.remoteId}`)
        : Effect.fail(untakable(id))
  );

/* The key the app shares an object under: canvas_<file>, todo_<file>_<item> or the artifact id. */
export const viewableKeyOf = (id: string) =>
  Effect.flatMap(targetOf(id), (target) => {
    switch (target._tag) {
      case "ChatFile":
        return Effect.succeed(`canvas_${target.fileId}`);
      case "ListItem":
        return Effect.succeed(`todo_${target.fileId}_${target.itemId}`);
      case "Prefixed":
        if (target.prefix === "aart") {
          return Effect.succeed(id);
        }
        return target.prefix === "doc"
          ? canvasOfDocument(id)
          : Effect.fail(untakable(id));
      default:
        return Effect.fail(untakable(id));
    }
  }).pipe(Effect.map((key) => key as ViewableKey));

export const shareOf = (
  id: string,
  share: ViewableShare | null
): PublicShare => ({
  id,
  url:
    share === null
      ? null
      : new URL(sharedPagePath(share.token), PUBLIC_ORIGIN).toString(),
  source: "avazal",
  shared: share !== null,
  enabledBy: share?.enabledBy ?? null,
  enabledAt: share?.enabledAt ?? null,
});
