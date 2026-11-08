import type {
  WorkObject,
  WorkObjectAction,
  WorkObjectField,
  WorkObjectValue,
} from "@avazal/schema/chat/messages/message";
import { Option, Schema } from "effect";
import {
  SlackWorkObject,
  SlackWorkObjectButton,
  SlackWorkObjectField,
  type SlackWorkObjectLayout,
} from "../schemas/work-object";
import { toId, toIds } from "./ids";
import { plainToRichText } from "./mrkdwn/mrkdwn";
import { fromRichTextBlocks } from "./rich-text/rich-text";
import { epochSecondsToDate } from "./ts";

const decodeEntity = Schema.decodeUnknownOption(SlackWorkObject);
const decodeField = Schema.decodeUnknownOption(SlackWorkObjectField);
const decodeButton = Schema.decodeUnknownOption(SlackWorkObjectButton);

const memberIds = (field: SlackWorkObjectField) =>
  toIds((field.user ?? []).flatMap((user) => user.user_id ?? []));

const textValue = (field: SlackWorkObjectField): WorkObjectValue | null => {
  const rich =
    field.rich_text === undefined
      ? null
      : fromRichTextBlocks([field.rich_text]).pipe(Option.getOrNull);
  if (rich !== null) {
    return { _tag: "Text", text: rich };
  }
  return field.text === undefined
    ? null
    : { _tag: "Text", text: plainToRichText(String(field.text)) };
};

const fieldValue = (field: SlackWorkObjectField): WorkObjectValue | null => {
  const tags = (field.tag ?? []).map((tag) => ({
    label: tag.text,
    color: tag.color ?? null,
  }));
  if (tags.length > 0) {
    return { _tag: "Tags", tags };
  }
  const members = memberIds(field);
  if (members.length > 0) {
    return { _tag: "Members", memberIds: members };
  }
  const [seconds] = field.timestamp ?? [];
  if (seconds !== undefined) {
    return { _tag: "Timestamp", at: epochSecondsToDate(seconds) };
  }
  return textValue(field);
};

const fieldsOf = (layout: SlackWorkObjectLayout) =>
  (layout.fields?.elements ?? []).flatMap((raw) =>
    decodeField(raw).pipe(Option.toArray)
  );

const toField = (field: SlackWorkObjectField): readonly WorkObjectField[] => {
  const value = fieldValue(field);
  return value === null ? [] : [{ label: field.label, value }];
};

const updatedAt = (fields: readonly SlackWorkObjectField[]): Date | null => {
  const [seconds] =
    fields.find((field) => field.field_name === "date_updated")?.timestamp ??
    [];
  return seconds === undefined ? null : epochSecondsToDate(seconds);
};

const tone = (style: string | undefined): WorkObjectAction["tone"] => {
  if (style === "primary" || style === "danger") {
    return style;
  }
  return "default";
};

const toAction = (raw: unknown): readonly WorkObjectAction[] =>
  decodeButton(raw).pipe(
    Option.match({
      onNone: () => [],
      onSome: (button) => [
        {
          label: button.text.text,
          url: button.url ?? null,
          tone: tone(button.style),
        },
      ],
    })
  );

const layoutOf = (layouts: SlackWorkObject["layouts"]) =>
  layouts.expanded ?? Object.values(layouts)[0];

const subtitleOf = (entity: SlackWorkObject, layout: SlackWorkObjectLayout) => {
  if (layout.subtitle !== undefined) {
    return layout.subtitle.text;
  }
  return entity.display_type === undefined
    ? null
    : [entity.display_type, entity.product_name]
        .filter((part) => part !== undefined)
        .join(" in ");
};

export const workObject = (
  raw: unknown,
  fallbackUrl: string | undefined
): WorkObject | null =>
  Option.gen(function* () {
    const entity = yield* decodeEntity(raw);
    const layout = yield* Option.fromNullable(layoutOf(entity.layouts));
    const title = yield* Option.fromNullable(layout.title?.text);
    const fields = fieldsOf(layout);
    return {
      _tag: "WorkObject" as const,
      appId: toId(entity.app_id),
      url: entity.external_url ?? fallbackUrl ?? null,
      source:
        layout.header_title?.text ??
        entity.product_name ??
        entity.app_name ??
        null,
      title,
      subtitle: subtitleOf(entity, layout),
      fields: fields.flatMap(toField),
      actions: (layout.actions?.primary_actions ?? []).flatMap(toAction),
      updatedAt: updatedAt(fields),
    };
  }).pipe(Option.getOrNull);
