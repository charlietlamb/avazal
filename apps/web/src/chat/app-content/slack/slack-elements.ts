import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { Option, Schema } from "effect";
import type {
  AppAction,
  AppConfirm,
  AppControl,
  AppOption,
  InputKind,
  PickerKind,
  SelectSource,
} from "@/chat/app-content/app-content";
import { plainOf, TextObject } from "@/chat/app-content/slack/slack-text";

const SlackOptionSchema = Schema.Struct({
  text: TextObject,
  value: Schema.String,
  description: Schema.optional(TextObject),
  url: Schema.optional(Schema.String),
});
type SlackOption = typeof SlackOptionSchema.Type;

const Confirm = Schema.Struct({
  title: Schema.optional(TextObject),
  text: Schema.optional(TextObject),
  confirm: Schema.optional(TextObject),
  deny: Schema.optional(TextObject),
  style: Schema.optional(Schema.Literal("primary", "danger")),
});

const Element = Schema.Struct({
  type: Schema.String,
  icon: Schema.optional(Schema.String),
  action_id: Schema.optional(Schema.String),
  text: Schema.optional(TextObject),
  value: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  style: Schema.optional(Schema.Literal("primary", "danger")),
  confirm: Schema.optional(Confirm),
  options: Schema.optional(Schema.Array(SlackOptionSchema)),
  option_groups: Schema.optional(
    Schema.Array(Schema.Struct({ options: Schema.Array(SlackOptionSchema) }))
  ),
  placeholder: Schema.optional(TextObject),
  initial_option: Schema.optional(SlackOptionSchema),
  initial_options: Schema.optional(Schema.Array(SlackOptionSchema)),
  initial_user: Schema.optional(Schema.String),
  initial_users: Schema.optional(Schema.Array(Schema.String)),
  initial_conversation: Schema.optional(Schema.String),
  initial_conversations: Schema.optional(Schema.Array(Schema.String)),
  initial_channel: Schema.optional(Schema.String),
  initial_channels: Schema.optional(Schema.Array(Schema.String)),
  initial_date: Schema.optional(Schema.String),
  initial_time: Schema.optional(Schema.String),
  initial_date_time: Schema.optional(Schema.Number),
  initial_value: Schema.optional(Schema.String),
  multiline: Schema.optional(Schema.Boolean),
  image_url: Schema.optional(Schema.String),
  alt_text: Schema.optional(Schema.String),
  slack_file: Schema.optional(
    Schema.Struct({
      url: Schema.optional(Schema.String),
      id: Schema.optional(Schema.String),
    })
  ),
});
type SlackElement = typeof Element.Type;

const decodeElement = Schema.decodeUnknownOption(Element);

const SELECTS: Readonly<
  Record<string, { readonly source: SelectSource; readonly multi: boolean }>
> = {
  static_select: { source: "static", multi: false },
  multi_static_select: { source: "static", multi: true },
  users_select: { source: "users", multi: false },
  multi_users_select: { source: "users", multi: true },
  conversations_select: { source: "conversations", multi: false },
  multi_conversations_select: { source: "conversations", multi: true },
  channels_select: { source: "channels", multi: false },
  multi_channels_select: { source: "channels", multi: true },
  external_select: { source: "external", multi: false },
  multi_external_select: { source: "external", multi: true },
};

const PICKERS: Readonly<Record<string, PickerKind>> = {
  datepicker: "date",
  timepicker: "time",
  datetimepicker: "datetime",
};

const INPUTS: Readonly<Record<string, InputKind>> = {
  plain_text_input: "text",
  rich_text_input: "text",
  number_input: "number",
  email_text_input: "email",
  url_text_input: "url",
};

const option = (raw: SlackOption): AppOption => ({
  label: shortcodeText(raw.text.text),
  value: raw.value,
  description: plainOf(raw.description),
  url: raw.url ?? null,
});

const actionOf = (
  element: SlackElement,
  blockId: string | null
): AppAction | null =>
  element.action_id === undefined
    ? null
    : {
        actionId: element.action_id,
        blockId,
        value: element.value ?? null,
      };

const confirmOf = (element: SlackElement): AppConfirm | null => {
  const confirm = element.confirm;
  if (confirm === undefined) {
    return null;
  }
  return {
    title: plainOf(confirm.title) ?? "Are you sure?",
    text: plainOf(confirm.text) ?? "",
    confirm: plainOf(confirm.confirm) ?? "Confirm",
    deny: plainOf(confirm.deny) ?? "Cancel",
    danger: confirm.style === "danger",
  };
};

const optionsOf = (element: SlackElement): readonly AppOption[] => [
  ...(element.options ?? []).map(option),
  ...(element.option_groups ?? []).flatMap((group) =>
    group.options.map(option)
  ),
];

const initialOf = (element: SlackElement): readonly string[] => [
  ...(element.initial_option === undefined
    ? []
    : [element.initial_option.value]),
  ...(element.initial_options ?? []).map((entry) => entry.value),
  ...[
    element.initial_user,
    element.initial_conversation,
    element.initial_channel,
  ].flatMap((id) => (id === undefined ? [] : [id])),
  ...(element.initial_users ?? []),
  ...(element.initial_conversations ?? []),
  ...(element.initial_channels ?? []),
];

const pickerInitial = (element: SlackElement): string | null => {
  if (element.initial_date_time !== undefined) {
    return new Date(element.initial_date_time * 1000).toISOString();
  }
  return element.initial_date ?? element.initial_time ?? null;
};

const unknownControl = (type: string): AppControl => ({
  kind: "unknown",
  label: `A ${type.replaceAll("_", " ")}`,
});

const fromElement = (
  element: SlackElement,
  blockId: string | null
): AppControl => {
  const action = actionOf(element, blockId);
  const confirm = confirmOf(element);
  const select = SELECTS[element.type];
  if (select !== undefined) {
    return {
      kind: "select",
      select: {
        ...select,
        action,
        confirm,
        options: optionsOf(element),
        initial: initialOf(element),
        placeholder: plainOf(element.placeholder),
      },
    };
  }
  const picker = PICKERS[element.type];
  if (picker !== undefined) {
    return {
      kind: "picker",
      picker,
      action,
      initial: pickerInitial(element),
      placeholder: plainOf(element.placeholder),
    };
  }
  const input = INPUTS[element.type];
  if (input !== undefined) {
    return {
      kind: "input",
      input,
      action,
      multiline:
        element.multiline === true || element.type === "rich_text_input",
      initial: element.initial_value ?? null,
      placeholder: plainOf(element.placeholder),
    };
  }
  switch (element.type) {
    case "icon_button":
    case "button":
      return element.text === undefined
        ? unknownControl(element.type)
        : {
            kind: "button",
            button: {
              ...(element.icon ? { icon: element.icon } : {}),
              action,
              confirm,
              label: shortcodeText(element.text.text),
              tone: element.style ?? "default",
              url: element.url ?? null,
            },
          };
    case "overflow":
      return { kind: "overflow", action, confirm, options: optionsOf(element) };
    case "checkboxes":
    case "radio_buttons":
      return {
        kind: "choices",
        style: element.type === "checkboxes" ? "checkboxes" : "radios",
        action,
        options: optionsOf(element),
        selected: initialOf(element),
      };
    case "image": {
      const url = element.image_url ?? element.slack_file?.url;
      return url === undefined
        ? unknownControl(element.type)
        : { kind: "image", url, alt: element.alt_text ?? "" };
    }
    default:
      return unknownControl(element.type);
  }
};

export const control = (
  raw: unknown,
  blockId: string | null
): AppControl | null =>
  Option.match(decodeElement(raw), {
    onNone: () => null,
    onSome: (element) => fromElement(element, blockId),
  });
