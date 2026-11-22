import type { ListFieldKind, NewListField } from "@avazal/schema/tasks/tasks";

const SLACK_TYPE: Readonly<Record<ListFieldKind, string>> = {
  text: "text",
  number: "number",
  select: "select",
  person: "user",
  date: "date",
  checkbox: "checkbox",
  rating: "rating",
  vote: "vote",
  link: "link",
  email: "email",
  phone: "phone",
  message: "message",
  channel: "channel",
  canvas: "canvas",
  attachment: "attachment",
  reference: "reference",
  created_by: "created_by",
  last_edited_by: "last_edited_by",
  created_time: "created_time",
  last_edited_time: "last_edited_time",
};

const CHOICE_COLORS = [
  "blue",
  "green",
  "yellow",
  "red",
  "purple",
  "orange",
  "cyan",
  "pink",
  "gray",
  "brown",
  "indigo",
] as const;

const RATING = { emoji: ":star:", max: 5 };

const ENTITY: ReadonlySet<ListFieldKind> = new Set(["person", "channel"]);

const PRIMARY = {
  key: "name",
  name: "Name",
  type: "text",
  is_primary_column: true,
};

const optionsOf = (field: NewListField) => {
  if (field.kind === "select") {
    return {
      format: field.multi ? "multi_select" : "single_select",
      choices: field.options.map((label, index) => ({
        value: `opt${index + 1}`,
        label,
        color: CHOICE_COLORS[index % CHOICE_COLORS.length],
      })),
    };
  }
  if (ENTITY.has(field.kind)) {
    return { format: field.multi ? "multi_entity" : "single_entity" };
  }
  return field.kind === "rating" ? RATING : undefined;
};

export const slackListSchema = (fields: readonly NewListField[]) => [
  PRIMARY,
  ...fields.map((field, index) => {
    const options = optionsOf(field);
    return {
      key: `field${index + 1}`,
      name: field.name,
      type: SLACK_TYPE[field.kind],
      ...(options === undefined ? {} : { options }),
    };
  }),
];
