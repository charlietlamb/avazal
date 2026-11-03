import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat-rich-text";
import { fromRichTextBlocks } from "@avazal/slack/rich-text";
import { Option, Schema } from "effect";
import type {
  AppBlock,
  AppCall,
  AppControl,
  AppField,
  AppFile,
  ContextElement,
} from "@/chat/app-content/app-content";
import { markdownBlocks } from "@/chat/app-content/markdown";
import { control } from "@/chat/app-content/slack-elements";
import {
  planTask,
  SlackPlan,
  SlackTaskCard,
} from "@/chat/app-content/slack-plan";
import { TableBlock, table } from "@/chat/app-content/slack-table";
import {
  inlinesOf,
  plainOf,
  richText,
  TextObject,
} from "@/chat/app-content/slack-text";
import { shortcodeText } from "@/chat/emoji";
import { richBlock } from "./slack-rich-blocks";

const FIELD_LABEL = /^\*([^*\n]+)\*\n([\s\S]*)$/;

const Elements = Schema.Array(Schema.Unknown);
const blockId = Schema.optional(Schema.String);

const SlackFileRef = Schema.Struct({
  url: Schema.optional(Schema.String),
  id: Schema.optional(Schema.String),
});

const CallParticipant = Schema.Struct({
  slack_id: Schema.optional(Schema.String),
  external_id: Schema.optional(Schema.String),
});

const RemoteFile = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  filetype: Schema.optional(Schema.String),
  pretty_type: Schema.optional(Schema.String),
  external_url: Schema.optional(Schema.String),
  permalink: Schema.optional(Schema.String),
});

const Block = Schema.Union(
  SlackPlan,
  SlackTaskCard,
  Schema.Struct({ type: Schema.Literal("header"), text: TextObject }),
  Schema.Struct({ type: Schema.Literal("divider") }),
  Schema.Struct({
    type: Schema.Literal("section"),
    block_id: blockId,
    text: Schema.optional(TextObject),
    fields: Schema.optional(Schema.Array(TextObject)),
    accessory: Schema.optional(Schema.Unknown),
  }),
  Schema.Struct({ type: Schema.Literal("context"), elements: Elements }),
  Schema.Struct({
    type: Schema.Literal("actions"),
    block_id: blockId,
    elements: Elements,
  }),
  Schema.Struct({ type: Schema.Literal("rich_text"), elements: Elements }),
  Schema.Struct({ type: Schema.Literal("markdown"), text: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("image"),
    image_url: Schema.optional(Schema.String),
    slack_file: Schema.optional(SlackFileRef),
    alt_text: Schema.optional(Schema.String),
    title: Schema.optional(TextObject),
  }),
  TableBlock,
  Schema.Struct({
    type: Schema.Literal("video"),
    title: TextObject,
    title_url: Schema.optional(Schema.String),
    video_url: Schema.String,
    thumbnail_url: Schema.String,
    alt_text: Schema.optional(Schema.String),
    description: Schema.optional(TextObject),
    author_name: Schema.optional(Schema.String),
    provider_name: Schema.optional(Schema.String),
    provider_icon_url: Schema.optional(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal("file"),
    external_id: Schema.String,
    source: Schema.optional(Schema.String),
    file: Schema.optional(RemoteFile),
  }),
  Schema.Struct({
    type: Schema.Literal("call"),
    call: Schema.Struct({
      v1: Schema.Struct({
        name: Schema.optional(Schema.String),
        join_url: Schema.optional(Schema.String),
        date_start: Schema.optional(Schema.Number),
        date_end: Schema.optional(Schema.Number),
        active_participants: Schema.optional(Schema.Array(CallParticipant)),
        all_participants: Schema.optional(Schema.Array(CallParticipant)),
      }),
    }),
  }),
  Schema.Struct({
    type: Schema.Literal("input"),
    block_id: blockId,
    label: TextObject,
    element: Schema.Unknown,
    hint: Schema.optional(TextObject),
    optional: Schema.optional(Schema.Boolean),
  })
);
type Block = typeof Block.Type;

const decodeBlocks = Schema.decodeUnknownOption(Schema.Array(Schema.Unknown));
const decodeBlock = Schema.decodeUnknownOption(Block);
const decodeType = Schema.decodeUnknownOption(
  Schema.Struct({ type: Schema.String })
);
const decodeText = Schema.decodeUnknownOption(TextObject);
const decodeImage = Schema.decodeUnknownOption(
  Schema.Struct({
    type: Schema.Literal("image"),
    image_url: Schema.optional(Schema.String),
    slack_file: Schema.optional(SlackFileRef),
    alt_text: Schema.optional(Schema.String),
  })
);

const field = (object: TextObject): AppField => {
  const match = object.type === "mrkdwn" ? FIELD_LABEL.exec(object.text) : null;
  if (match === null) {
    return { label: null, value: richText(object) };
  }
  const [, label = "", value = ""] = match;
  return { label, value: richText({ type: "mrkdwn", text: value }) };
};

const contextImage = (raw: unknown): ContextElement | null =>
  Option.match(decodeImage(raw), {
    onNone: () => null,
    onSome: (image) => {
      const url = image.image_url ?? image.slack_file?.url;
      return url === undefined
        ? null
        : { kind: "image", url, alt: image.alt_text ?? "" };
    },
  });

const joinText = (
  last: ContextElement | undefined,
  inlines: readonly Inline[]
): readonly Inline[] => {
  const [section] = last?.kind === "text" ? last.text.blocks : [];
  return section?._tag === "Section"
    ? [...section.inlines, { _tag: "Text", text: " " }, ...inlines]
    : inlines;
};

const contextElements = (
  elements: readonly unknown[]
): readonly ContextElement[] => {
  const out: ContextElement[] = [];
  for (const raw of elements) {
    const text = decodeText(raw);
    if (Option.isNone(text)) {
      const image = contextImage(raw);
      if (image !== null) {
        out.push(image);
      }
      continue;
    }
    const last = out.at(-1);
    const inlines = joinText(last, inlinesOf(text.value));
    const element: ContextElement = {
      kind: "text",
      text: { blocks: [{ _tag: "Section", inlines }] },
    };
    if (last?.kind === "text") {
      out[out.length - 1] = element;
    } else {
      out.push(element);
    }
  }
  return out;
};

const controls = (
  elements: readonly unknown[],
  id: string | null
): readonly AppControl[] =>
  elements.flatMap((element) => control(element, id) ?? []);

const epoch = (seconds: number | undefined) =>
  seconds === undefined || seconds === 0 ? null : new Date(seconds * 1000);

const callOf = (block: Extract<Block, { type: "call" }>): AppCall => {
  const call = block.call.v1;
  const active = call.active_participants ?? [];
  return {
    title: call.name ?? "Call",
    joinUrl: call.join_url ?? null,
    startedAt: epoch(call.date_start),
    endedAt: epoch(call.date_end),
    participants: (call.date_end ? call.all_participants : active)?.length ?? 0,
    memberIds: active.flatMap((entry) =>
      entry.slack_id === undefined ? [] : [entry.slack_id]
    ),
  };
};

const fileOf = (block: Extract<Block, { type: "file" }>): AppFile => {
  const file = block.file;
  return {
    id: file?.id ?? block.external_id,
    name: file?.title ?? file?.name ?? "Remote file",
    fileType: file?.filetype ?? null,
    detail: file?.pretty_type ?? null,
    url: file?.external_url ?? file?.permalink ?? null,
  };
};

const imageOf = (
  block: Extract<Block, { type: "image" }>
): readonly AppBlock[] => {
  const url = block.image_url ?? block.slack_file?.url;
  const fileId = block.slack_file?.id;
  const title = plainOf(block.title);
  const alt = block.alt_text ?? "";
  if (url !== undefined) {
    return [{ kind: "image", alt, title, source: { kind: "url", url } }];
  }
  return fileId === undefined
    ? []
    : [{ kind: "image", alt, title, source: { kind: "file", fileId } }];
};

const TRAILING_SLASH = /\/+$/;

const blockInlines = (block: RichTextBlock): readonly Inline[] =>
  block._tag === "List" ? block.items.flat() : block.inlines;

const sameUrl = (a: string, b: string) =>
  a.replace(TRAILING_SLASH, "") === b.replace(TRAILING_SLASH, "");

const linksTo = (text: RichText, url: string) =>
  text.blocks
    .flatMap(blockInlines)
    .some((inline) => inline._tag === "Link" && sameUrl(inline.url, url));

const repeatsLink = (accessory: AppControl | null, text: RichText) =>
  accessory?.kind === "button" &&
  accessory.button.url !== null &&
  linksTo(text, accessory.button.url);

const sectionOf = (
  block: Extract<Block, { type: "section" }>
): readonly AppBlock[] => {
  const parsed =
    block.accessory === undefined
      ? null
      : control(block.accessory, block.block_id ?? null);
  const body: RichText =
    block.text === undefined ? { blocks: [] } : richText(block.text);
  const accessory = repeatsLink(parsed, body) ? null : parsed;
  const text: readonly AppBlock[] =
    block.text === undefined && accessory === null
      ? []
      : [{ kind: "text", text: body, accessory }];
  const fields: readonly AppBlock[] =
    block.fields === undefined || block.fields.length === 0
      ? []
      : [{ kind: "fields", fields: block.fields.map(field) }];
  return [...text, ...fields];
};

const fromBlock = (block: Block): readonly AppBlock[] => {
  switch (block.type) {
    case "plan":
      return [
        { kind: "plan", title: block.title, tasks: block.tasks.map(planTask) },
      ];
    case "task_card":
      return [{ kind: "task", task: planTask(block) }];
    case "header":
      return [{ kind: "heading", text: shortcodeText(block.text.text) }];
    case "divider":
      return [{ kind: "divider" }];
    case "image":
      return imageOf(block);
    case "context":
      return [{ kind: "context", elements: contextElements(block.elements) }];
    case "rich_text":
      return Option.match(fromRichTextBlocks([block]), {
        onNone: () => [],
        onSome: (text) => [{ kind: "rich", text }],
      });
    case "markdown":
      return markdownBlocks(block.text);
    case "actions":
      return [
        {
          kind: "actions",
          controls: controls(block.elements, block.block_id ?? null),
        },
      ];
    case "table":
      return [{ kind: "data_table", table: table(block) }];
    case "video":
      return [
        {
          kind: "video",
          video: {
            title: shortcodeText(block.title.text),
            url: block.title_url ?? block.video_url,
            thumbnailUrl: block.thumbnail_url,
            alt: block.alt_text ?? block.title.text,
            caption:
              [block.author_name, plainOf(block.description)]
                .filter((part) => part !== undefined && part !== null)
                .join(" · ") || null,
            provider: block.provider_name ?? null,
            providerIconUrl: block.provider_icon_url ?? null,
          },
        },
      ];
    case "file":
      return [{ kind: "file", file: fileOf(block) }];
    case "call":
      return [{ kind: "call", call: callOf(block) }];
    case "input": {
      const element = control(block.element, block.block_id ?? null);
      return element === null
        ? []
        : [
            {
              kind: "input",
              label: shortcodeText(block.label.text),
              hint: plainOf(block.hint),
              optional: block.optional === true,
              control: element,
            },
          ];
    }
    default:
      return sectionOf(block);
  }
};

const unknownBlock = (raw: unknown): AppBlock => ({
  kind: "unknown",
  label: Option.match(decodeType(raw), {
    onNone: () => "A block",
    onSome: ({ type }) => `A ${type.replaceAll("_", " ")} block`,
  }),
});

export const slackBlocks = (payload: unknown, depth = 0): readonly AppBlock[] =>
  Option.match(decodeBlocks(payload), {
    onNone: () => [],
    onSome: (raw) =>
      raw.flatMap((entry) =>
        Option.match(decodeBlock(entry), {
          onNone: () => [
            depth < 8
              ? (richBlock(entry, (items) => slackBlocks(items, depth + 1)) ??
                unknownBlock(entry))
              : unknownBlock(entry),
          ],
          onSome: fromBlock,
        })
      ),
  });
