import { Option, Schema } from "effect";
import { LenientNumber, LenientPositions } from "./lenient";
import { SlackListViews } from "./lists/list-views";
import { SlackFile } from "./messages/file";
import { SlackMessage } from "./messages/message";
import { paged } from "./responses";

export const SlackBookmark = Schema.Struct({
  id: Schema.String,
  title: Schema.optional(Schema.String),
  link: Schema.optional(Schema.NullOr(Schema.String)),
  emoji: Schema.optional(Schema.NullOr(Schema.String)),
  icon_url: Schema.optional(Schema.NullOr(Schema.String)),
  type: Schema.optional(Schema.String),
  parent_id: Schema.optional(Schema.NullOr(Schema.String)),
});
export type SlackBookmark = typeof SlackBookmark.Type;

export const BookmarksList = Schema.Struct({
  bookmarks: Schema.Array(SlackBookmark),
});

export const BookmarkResult = Schema.Struct({ bookmark: SlackBookmark });

export const PinsList = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      type: Schema.optional(Schema.String),
      message: Schema.optional(SlackMessage),
    })
  ),
});

const SlackListChoice = Schema.Struct({
  value: Schema.String,
  label: Schema.optional(Schema.String),
  color: Schema.optional(Schema.String),
});

export const SlackListColumn = Schema.Struct({
  id: Schema.String,
  key: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  type: Schema.String,
  is_primary_column: Schema.optional(Schema.Boolean),
  options: Schema.optional(
    Schema.Struct({
      choices: Schema.optional(Schema.Array(SlackListChoice)),
      format: Schema.optional(Schema.String),
    })
  ),
});
export type SlackListColumn = typeof SlackListColumn.Type;

export const SurfaceFile = Schema.Struct({
  ...SlackFile.fields,
  access: Schema.optional(Schema.String),
  editable: Schema.optional(Schema.Boolean),
  updated: Schema.optional(Schema.Number),
  last_editor: Schema.optional(Schema.String),
  list_metadata: Schema.optional(
    Schema.Struct({
      schema: Schema.optional(Schema.Array(SlackListColumn)),
      default_view: Schema.optional(Schema.NullOr(Schema.String)),
      views: Schema.optional(SlackListViews),
    })
  ),
});
export type SurfaceFile = typeof SurfaceFile.Type;

export const SurfaceFileInfo = Schema.Struct({ file: SurfaceFile });

export const SlackListField = Schema.Struct({
  column_id: Schema.String,
  key: Schema.optional(Schema.String),
  value: Schema.optional(Schema.Unknown),
  text: Schema.optional(Schema.String),
  select: Schema.optional(Schema.Array(Schema.String)),
  user: Schema.optional(Schema.Array(Schema.String)),
  date: Schema.optional(Schema.Array(Schema.String)),
  number: Schema.optional(Schema.Array(Schema.Number)),
  checkbox: Schema.optional(Schema.Boolean),
  rich_text: Schema.optional(Schema.Array(Schema.Unknown)),
  rating: Schema.optional(Schema.Array(Schema.Unknown)),
  link: Schema.optional(Schema.Array(Schema.Unknown)),
  message: Schema.optional(Schema.Array(Schema.Unknown)),
  reference: Schema.optional(Schema.Array(Schema.Unknown)),
  attachment: Schema.optional(Schema.Array(Schema.Unknown)),
  channel: Schema.optional(Schema.Array(Schema.Unknown)),
  canvas: Schema.optional(Schema.Array(Schema.Unknown)),
  email: Schema.optional(Schema.Array(Schema.String)),
  phone: Schema.optional(Schema.Array(Schema.String)),
  timestamp: Schema.optional(Schema.Array(Schema.Unknown)),
});
export type SlackListField = typeof SlackListField.Type;

const ColumnRef = Schema.Struct({ column_id: Schema.String });
const decodeField = Schema.decodeUnknownOption(SlackListField);
const decodeColumnRef = Schema.decodeUnknownOption(ColumnRef);

const LenientField = Schema.transform(Schema.Unknown, SlackListField, {
  strict: true,
  decode: (raw) =>
    Option.getOrElse(decodeField(raw), () => ({
      column_id: Option.match(decodeColumnRef(raw), {
        onNone: () => "",
        onSome: (ref) => ref.column_id,
      }),
    })),
  encode: (field) => field,
});

export const SlackListItem = Schema.Struct({
  id: Schema.String,
  fields: Schema.Array(LenientField),
  date_created: Schema.optional(Schema.Unknown),
  created_by: Schema.optional(Schema.String),
  updated_timestamp: Schema.optional(Schema.Unknown),
  position: Schema.optional(LenientNumber),
  view_positions: Schema.optional(LenientPositions),
});

export const ListItemResult = Schema.Struct({ item: SlackListItem });

export const ListItemInfo = Schema.Struct({
  list: Schema.Struct({
    access: Schema.optional(Schema.String),
    editable: Schema.optional(Schema.Boolean),
    list_metadata: Schema.optional(
      Schema.Struct({ schema: Schema.optional(Schema.Array(SlackListColumn)) })
    ),
  }),
  record: SlackListItem,
});
export type SlackListItem = typeof SlackListItem.Type;

export const ListItems = Schema.Struct({
  items: Schema.Array(SlackListItem),
  ...paged,
});
