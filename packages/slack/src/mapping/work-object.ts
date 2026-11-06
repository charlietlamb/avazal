import type {
  WorkObject,
  WorkObjectAction,
  WorkObjectField,
} from "@avazal/schema/chat-message";
import type { Inline, RichText } from "@avazal/schema/chat-rich-text";
import { Option, Schema } from "effect";
import {
  SlackWorkObject,
  SlackWorkObjectButton,
  SlackWorkObjectField,
  type SlackWorkObjectLayout,
} from "../schemas/work-object";
import { toId } from "./ids";
import { plainToRichText } from "./mrkdwn";
import { fromRichTextBlocks } from "./rich-text";
import { epochSecondsToDate } from "./ts";

const decodeEntity = Schema.decodeUnknownOption(SlackWorkObject);
const decodeField = Schema.decodeUnknownOption(SlackWorkObjectField);
const decodeButton = Schema.decodeUnknownOption(SlackWorkObjectButton);

const section = (inlines: readonly Inline[]): RichText | null =>
  inlines.length === 0 ? null : { blocks: [{ _tag: "Section", inlines }] };

const people = (field: SlackWorkObjectField): readonly Inline[] =>
  (field.user ?? []).flatMap((user) => {
    const memberId = toId(user.user_id);
    return memberId === null ? [] : [{ _tag: "MemberMention", memberId }];
  });

const dates = (field: SlackWorkObjectField): readonly Inline[] =>
  (field.timestamp ?? []).map((seconds) => {
    const at = epochSecondsToDate(seconds);
    return {
      _tag: "Date",
      at,
      format: "{ago}",
      fallback: at.toISOString(),
    };
  });

const fieldValue = (field: SlackWorkObjectField): RichText | null => {
  if (field.field_type === "timestamp" && (field.timestamp ?? []).length > 0) {
    return section(dates(field));
  }
  const rich =
    field.rich_text === undefined
      ? null
      : fromRichTextBlocks([field.rich_text]).pipe(Option.getOrNull);
  if (rich !== null) {
    return rich;
  }
  if (field.text !== undefined) {
    return plainToRichText(String(field.text));
  }
  return section([...people(field), ...dates(field)]);
};

const toField = (raw: unknown): readonly WorkObjectField[] =>
  decodeField(raw).pipe(
    Option.match({
      onNone: () => [],
      onSome: (field) => {
        const tags = (field.tag ?? []).map((tag) => ({
          label: tag.text,
          color: tag.color ?? null,
        }));
        const value = tags.length === 0 ? fieldValue(field) : null;
        return tags.length === 0 && value === null
          ? []
          : [{ label: field.label, value, tags }];
      },
    })
  );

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
    return {
      _tag: "WorkObject" as const,
      url: entity.external_url ?? fallbackUrl ?? null,
      source:
        layout.header_title?.text ??
        entity.product_name ??
        entity.app_name ??
        null,
      title,
      subtitle: subtitleOf(entity, layout),
      fields: (layout.fields?.elements ?? []).flatMap(toField),
      actions: (layout.actions?.primary_actions ?? []).flatMap(toAction),
    };
  }).pipe(Option.getOrNull);
