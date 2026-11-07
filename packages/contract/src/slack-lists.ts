import { SlackViewColumn } from "@avazal/slack/schemas/lists/list-views";
import { ListItems, SurfaceFileInfo } from "@avazal/slack/schemas/surfaces";
import { Either, Schema } from "effect";

export const SLACK_POSITIONS_NOTE =
  "Slack now returns item positions: update the Gaps in docs/design/todo-sheet-v2-spec.md";

interface RawView {
  readonly columns?: unknown;
  readonly id?: unknown;
  readonly type?: unknown;
}

const decodeColumns = Schema.decodeUnknownEither(Schema.Array(SlackViewColumn));

/* Every problem a list's files.info shape has under the app's schemas. */
export const viewProblems = (info: unknown): readonly string[] => {
  const decoded = Schema.decodeUnknownEither(SurfaceFileInfo)(info);
  if (Either.isLeft(decoded)) {
    return [`files.info: ${decoded.left.message}`];
  }
  const meta = decoded.right.file.list_metadata;
  const dropped = (meta?.views ?? []).flatMap((view, index) =>
    view === null ? [`view ${index} failed to decode`] : []
  );
  const raw = (info as { file?: { list_metadata?: { views?: RawView[] } } })
    .file?.list_metadata?.views;
  const columns = (raw ?? [])
    .filter((view) => view.type !== "record")
    .flatMap((view) => {
      const result = decodeColumns(view.columns);
      if (Either.isLeft(result)) {
        return [`view ${String(view.id)} columns: ${result.left.message}`];
      }
      return result.right.some((column) => column.position === null)
        ? [`view ${String(view.id)} has a column without a position`]
        : [];
    });
  return [
    ...(raw === undefined || raw.length === 0 ? ["no views"] : []),
    ...dropped,
    ...columns,
  ];
};

export const itemProblems = (items: unknown): readonly string[] => {
  const decoded = Schema.decodeUnknownEither(ListItems)(items);
  return Either.isLeft(decoded)
    ? [`slackLists.items.list: ${decoded.left.message}`]
    : [];
};

export const itemsWithPositions = (items: unknown): readonly string[] =>
  ((items as { items?: Record<string, unknown>[] }).items ?? []).flatMap(
    (item) =>
      "position" in item || "view_positions" in item ? [String(item.id)] : []
  );
