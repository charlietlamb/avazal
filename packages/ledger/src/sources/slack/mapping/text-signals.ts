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

export const linksOf = (text: string) =>
  distinct(Array.from(text.matchAll(LINK), (match) => match[1]));

export const filesOf = (files: readonly SlackFile[]) =>
  files.map((file) => ({
    name: file.name ?? file.title ?? file.id ?? "file",
    link: file.permalink ?? file.url_private,
  }));

export const attachmentsOf = (attachments: readonly SlackAttachment[]) =>
  attachments.map((attachment) => ({
    title: attachment.title,
    link: attachment.title_link ?? attachment.original_url,
    from: attachment.from_url,
    service: attachment.service_name,
  }));
