import {
  plainRichText,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import { fromRichTextBlocks } from "@avazal/slack/mapping/rich-text/rich-text";
import { Option, Schema } from "effect";
import type { AppBlock, AppCard, AppControl, DataCell } from "../app-content";
import { columnAlign } from "../data-table-view";
import { ChartSchema } from "./slack-chart";
import { control } from "./slack-elements";
import { richText, TextObject } from "./slack-text";

const Image = Schema.Struct({
  image_url: Schema.String,
  alt_text: Schema.optional(Schema.String),
});
const Text = Schema.Union(TextObject, Schema.String);
const Actions = Schema.Union(
  Schema.Array(Schema.Unknown),
  Schema.Struct({ elements: Schema.Array(Schema.Unknown) })
);
const Card = Schema.Struct({
  type: Schema.Literal("card"),
  block_id: Schema.optional(Schema.String),
  title: Schema.optional(Text),
  subtitle: Schema.optional(Text),
  body: Schema.optional(Text),
  subtext: Schema.optional(Text),
  hero_image: Schema.optional(Image),
  icon: Schema.optional(Image),
  actions: Schema.optional(Actions),
});
const RichBlock = Schema.Union(
  Card,
  Schema.Struct({
    type: Schema.Literal("carousel"),
    elements: Schema.Array(Card),
  }),
  Schema.Struct({
    type: Schema.Literal("container"),
    title: Schema.optional(Text),
    rich_text_title: Schema.optional(Schema.Unknown),
    subtitle: Schema.optional(Text),
    icon: Schema.optional(Image),
    child_blocks: Schema.Array(Schema.Unknown),
    is_collapsible: Schema.optional(Schema.Boolean),
    default_collapsed: Schema.optional(Schema.Boolean),
    has_header_divider: Schema.optional(Schema.Boolean),
    width: Schema.optional(
      Schema.Literal("narrow", "standard", "wide", "full")
    ),
  }),
  Schema.Struct({
    type: Schema.Literal("context_actions"),
    block_id: Schema.optional(Schema.String),
    elements: Schema.Array(Schema.Unknown),
  }),
  Schema.Struct({
    type: Schema.Literal("data_table"),
    block_id: Schema.optional(Schema.String),
    caption: Schema.String,
    rows: Schema.Array(Schema.Array(Schema.Unknown)),
    page_size: Schema.optional(Schema.Finite),
    row_header_column_index: Schema.optional(Schema.Int),
  }),
  Schema.Struct({
    type: Schema.Literal("data_visualization"),
    title: Schema.String,
    chart: ChartSchema,
  })
);
const Feedback = Schema.Struct({
  type: Schema.Literal("feedback_buttons"),
  action_id: Schema.String,
  positive_button: Schema.Struct({ text: TextObject, value: Schema.String }),
  negative_button: Schema.Struct({ text: TextObject, value: Schema.String }),
});
const Cell = Schema.Union(
  Schema.Struct({
    type: Schema.Literal("raw_number"),
    value: Schema.Finite,
    text: Schema.optional(Schema.String),
  }),
  Schema.Struct({ type: Schema.Literal("raw_text"), text: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("action_cell"),
    element: Schema.Unknown,
  })
);
const textOf = (value: typeof Text.Type | undefined) => {
  if (value === undefined) {
    return plainRichText("");
  }
  return typeof value === "string"
    ? richText({ type: "mrkdwn", text: value })
    : richText(value);
};
const imageOf = (value: typeof Image.Type | undefined) =>
  value ? { url: value.image_url, alt: value.alt_text ?? "" } : null;
const controls = (
  items: readonly unknown[],
  id: string | null
): readonly AppControl[] =>
  items.flatMap((item) => {
    const feedback = Schema.decodeUnknownOption(Feedback)(item);
    if (Option.isSome(feedback)) {
      return [
        feedback.value.positive_button,
        feedback.value.negative_button,
      ].flatMap((button) => {
        const result = control(
          {
            ...button,
            type: "button",
            action_id: feedback.value.action_id,
            icon:
              button === feedback.value.positive_button
                ? "thumbs_up"
                : "thumbs_down",
          },
          id
        );
        return result ? [result] : [];
      });
    }
    const result = control(item, id);
    return result ? [result] : [];
  });
const actionItems = (actions: typeof Actions.Type | undefined) => {
  if (actions === undefined) {
    return [];
  }
  return "elements" in actions ? actions.elements : actions;
};
const cardOf = (card: typeof Card.Type): AppCard => ({
  kind: "card",
  title: textOf(card.title),
  subtitle: textOf(card.subtitle),
  body: textOf(card.body),
  subtext: textOf(card.subtext),
  image: imageOf(card.hero_image),
  icon: imageOf(card.icon),
  controls: controls(actionItems(card.actions), card.block_id ?? null),
});
const cellOf = (raw: unknown, id: string | null): DataCell => {
  const decoded = Schema.decodeUnknownOption(Cell)(raw);
  if (Option.isSome(decoded)) {
    const cell = decoded.value;
    if (cell.type === "raw_number") {
      return {
        text: plainRichText(cell.text ?? String(cell.value)),
        sort: cell.value,
        control: null,
      };
    }
    if (cell.type === "raw_text") {
      return { text: plainRichText(cell.text), sort: cell.text, control: null };
    }
    const button = control(cell.element, id);
    const label = button?.kind === "button" ? button.button.label : "";
    return { text: plainRichText(label), sort: label, control: button };
  }
  const text = Option.getOrElse(fromRichTextBlocks([raw]), () =>
    plainRichText("Unsupported cell")
  );
  return { text, sort: plainText(text), control: null };
};
const sourceId = Schema.decodeUnknownOption(
  Schema.Struct({ block_id: Schema.String })
);
const containerChildren = (
  items: readonly unknown[],
  decode: (items: unknown) => readonly AppBlock[]
) =>
  items.flatMap((raw, index) => {
    const id = Option.match(sourceId(raw), {
      onNone: () => String(index),
      onSome: (value) => value.block_id,
    });
    return decode([raw]).map((block, part) => ({
      ...block,
      sourceId: `${id}:${part}`,
    }));
  });
export const richBlock = (
  raw: unknown,
  children: (items: unknown) => readonly AppBlock[]
): AppBlock | null => {
  const result = Schema.decodeUnknownOption(RichBlock)(raw);
  if (Option.isNone(result)) {
    return null;
  }
  const block = result.value;
  switch (block.type) {
    case "card":
      return cardOf(block);
    case "carousel":
      return { kind: "carousel", cards: block.elements.map(cardOf) };
    case "context_actions":
      return {
        kind: "actions",
        controls: controls(block.elements, block.block_id ?? null),
      };
    case "data_visualization":
      return { kind: "chart", title: block.title, chart: block.chart };
    case "data_table": {
      const rows = block.rows.map((row) =>
        row.map((cell) => cellOf(cell, block.block_id ?? null))
      );
      return {
        kind: "data_table",
        table: {
          align: columnAlign(
            rows,
            Math.max(0, ...rows.map((row) => row.length))
          ),
          caption: block.caption,
          pageSize: Math.max(
            1,
            Math.min(100, Math.floor(block.page_size ?? 5))
          ),
          rowHeader: block.row_header_column_index ?? 0,
          rows,
        },
      };
    }
    case "container":
      return {
        kind: "container",
        title: Option.getOrElse(
          fromRichTextBlocks([block.rich_text_title]),
          () => textOf(block.title)
        ),
        subtitle: textOf(block.subtitle),
        icon: imageOf(block.icon),
        width: block.width ?? "standard",
        blocks: containerChildren(block.child_blocks, children),
        collapsible: block.is_collapsible === true,
        collapsed: block.default_collapsed === true,
        divider: block.has_header_divider === true,
      };
    default: {
      const exhaustive: never = block;
      return exhaustive;
    }
  }
};
