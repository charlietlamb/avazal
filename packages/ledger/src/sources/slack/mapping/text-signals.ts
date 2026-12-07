import type { SlackAttachment, SlackFile } from "../events/slack-events";

export const MENTION = /<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g;
const MARKUP = /[<>|]/g;
const LINK = /<((?:https?|mailto):[^>|]+)(?:\|[^>]*)?>/g;

const distinct = (values: Iterable<string | undefined>) => [
  ...new Set([...values].filter((value) => value !== undefined)),
];

export const mentionsOf = (text: string) =>
  distinct(Array.from(text.matchAll(MENTION), (match) => match[1]));

export const labelled = (
  text: string,
  people: Readonly<Record<string, { readonly name: string }>>
) =>
  text.replace(MENTION, (whole, user: string) => {
    const name = people[user]?.name;
    return name === undefined
      ? whole
      : `<@${user}|${name.replace(MARKUP, "")}>`;
  });

const TOKEN = /<([@#!]?)([^>|]+)(?:\|([^>]*))?>/g;
const BROADCASTS = new Set(["here", "channel", "everyone"]);
const STYLE = /(^|[\s(])([*_~`])(\S(?:.*?\S)?)\2(?=$|[\s.,!?:;)])/g;
const ENTITY = /&(amp|lt|gt);/g;
const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
};
const SPACE = /\s+/g;

type UserName = (user: string) => string | undefined;

const linkText = (target: string, label: string | undefined, urls: boolean) => {
  if (label === undefined || label === target) {
    return target;
  }
  return urls ? `${label} (${target})` : label;
};

const tokenText =
  (nameOf: UserName, urls: boolean) =>
  (_: string, sigil: string, target: string, written?: string) => {
    const label = written === "" ? undefined : written;
    switch (sigil) {
      case "@": {
        const name = label ?? nameOf(target);
        return name === undefined ? "" : `@${name}`;
      }
      case "#":
        return label === undefined ? "" : `#${label}`;
      case "!":
        return label ?? (BROADCASTS.has(target) ? `@${target}` : "");
      default:
        return linkText(target, label, urls);
    }
  };

export const plainText = (
  text: string,
  nameOf: UserName,
  { urls = false }: { readonly urls?: boolean } = {}
) =>
  text
    .replace(TOKEN, tokenText(nameOf, urls))
    .replace(STYLE, "$1$3")
    .replace(ENTITY, (_, name: string) => ENTITIES[name] ?? "")
    .replace(SPACE, " ")
    .trim();

export const linksOf = (text: string) =>
  distinct(Array.from(text.matchAll(LINK), (match) => match[1]));

export const filesOf = (files: readonly SlackFile[]) =>
  files.map((file) => ({
    name: file.name ?? file.title ?? file.id ?? "file",
    link: file.permalink ?? file.url_private,
  }));

const MAX_ATTACHMENT_TEXT = 2000;

const blockTexts = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap(blockTexts);
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.entries(value).flatMap(([key, entry]) =>
    key === "text" && typeof entry === "string" ? [entry] : blockTexts(entry)
  );
};

const attachmentText = (attachment: SlackAttachment) =>
  [
    attachment.pretext,
    attachment.text,
    ...(attachment.fields ?? []).map(({ title, value }) =>
      [title, value].filter(Boolean).join(": ")
    ),
    ...blockTexts(attachment.blocks),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_ATTACHMENT_TEXT) || undefined;

export const attachmentsOf = (attachments: readonly SlackAttachment[]) =>
  attachments.map((attachment) => ({
    title: attachment.title,
    link: attachment.title_link ?? attachment.original_url,
    from: attachment.from_url,
    service: attachment.service_name,
    text: attachmentText(attachment),
  }));
