import type {
  ConversationProperties,
  ConversationTab,
} from "@avazal/schema/chat";
import { Option, Schema } from "effect";
import { toId } from "./ids";

const Restriction = Schema.Struct({
  type: Schema.optional(Schema.Array(Schema.String)),
  user: Schema.optional(Schema.Array(Schema.String)),
});

const Tab = Schema.Struct({
  type: Schema.String,
  label: Schema.optional(Schema.String),
  data: Schema.optional(
    Schema.Struct({ file_id: Schema.optional(Schema.String) })
  ),
});

const Properties = Schema.Struct({
  posting_restrictions: Schema.optional(Restriction),
  threads_restrictions: Schema.optional(Restriction),
  tabs: Schema.optional(Schema.Array(Schema.Unknown)),
});

const decodeProperties = Schema.decodeUnknownOption(Properties);
const decodeTab = Schema.decodeUnknownOption(Tab);

type TabKind = ConversationTab["kind"];

const TAB_KINDS: Readonly<Record<string, { kind: TabKind; label: string }>> = {
  canvas: { kind: "canvas", label: "Canvas" },
  channel_canvas: { kind: "canvas", label: "Canvas" },
  list: { kind: "list", label: "List" },
  files: { kind: "files", label: "Files" },
  pins: { kind: "pins", label: "Pins" },
};

const isRestricted = (restriction: typeof Restriction.Type | undefined) =>
  (restriction?.type ?? []).length > 0 || (restriction?.user ?? []).length > 0;

const tab = (raw: unknown): readonly ConversationTab[] =>
  decodeTab(raw).pipe(
    Option.flatMap((value) =>
      Option.fromNullable(TAB_KINDS[value.type]).pipe(
        Option.map((known) => ({
          kind: known.kind,
          label: value.label ?? known.label,
          fileId: toId(value.data?.file_id),
        }))
      )
    ),
    Option.toArray
  );

const NONE: ConversationProperties = {
  postingRestricted: false,
  threadsRestricted: false,
  tabs: [],
  huddle: null,
};

export const conversationProperties = (raw: unknown): ConversationProperties =>
  decodeProperties(raw).pipe(
    Option.map((properties) => ({
      postingRestricted: isRestricted(properties.posting_restrictions),
      threadsRestricted: isRestricted(properties.threads_restrictions),
      tabs: (properties.tabs ?? []).flatMap(tab),
      huddle: null,
    })),
    Option.getOrElse(() => NONE)
  );
