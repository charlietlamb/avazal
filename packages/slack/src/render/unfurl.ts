import {
  canSee,
  isOpenInternal,
  isShared,
  type Place,
  type Rosters,
} from "@avazal/chat/domain/rosters";
import type { Block } from "@avazal/schema/slack/blocks";
import type {
  UnfurlContent,
  UnfurlLine,
  UnfurlSubject,
  UnfurlView,
} from "@avazal/schema/slack/links";
import { clip, escaped, linked, linkUrl, markup, plain } from "./text";
import { isoDayLabel } from "./times";

const NAME_MAX = 80;
const TITLE_MAX = 200;

const name = (value: string) => escaped(clip(value.trim(), NAME_MAX));

const title = (value: string) =>
  escaped(clip(value.trim() || "Untitled", TITLE_MAX));

const meta = (text: string): Block => ({
  type: "context",
  block_id: "unfurl-meta",
  elements: [markup(text, 2000)],
});

const linkedTitle = (url: string | undefined, text: string): Block => ({
  type: "section",
  block_id: "unfurl-title",
  text: markup(
    url === undefined ? `*${text}*` : `*${linked(url, text)}*`,
    3000
  ),
});

const openButton = (url: string | undefined, label: string): Block[] =>
  url === undefined
    ? []
    : [
        {
          type: "actions",
          block_id: "unfurl-open",
          elements: [
            {
              type: "button",
              action_id: "link:open",
              text: plain(label, 75),
              url,
            },
          ],
        },
      ];

const lineOf = (line: UnfurlLine) =>
  [
    title(line.title),
    ...(line.owner === undefined ? [] : [name(line.owner)]),
    ...(line.due === undefined ? [] : [isoDayLabel(line.due)]),
  ].join(" · ");

const contentBlocks = (
  url: string | undefined,
  content: UnfurlContent
): Block[] => {
  switch (content._tag) {
    case "List":
      return [
        meta(`Avazal · Todo list in #${name(content.conversationName)}`),
        linkedTitle(url, title(content.title)),
        {
          type: "context",
          block_id: "unfurl-counts",
          elements: [
            markup(`${content.open} open · ${content.done} done`, 2000),
          ],
        },
        ...(content.top.length === 0
          ? []
          : [
              {
                type: "section" as const,
                block_id: "unfurl-items",
                text: markup(
                  content.top.map((line) => `• ${lineOf(line)}`).join("\n"),
                  3000
                ),
              },
            ]),
        ...openButton(url, "Open list"),
      ];
    case "Item":
      return [
        meta(`Avazal · ${title(content.listTitle)}`),
        linkedTitle(url, title(content.title)),
        {
          type: "section",
          block_id: "unfurl-fields",
          fields: [
            markup(`*Owner*\n${name(content.owner ?? "Nobody")}`, 2000),
            markup(`*Status*\n${name(content.status)}`, 2000),
            ...(content.due === undefined
              ? []
              : [markup(`*Due*\n${isoDayLabel(content.due)}`, 2000)]),
          ],
        },
        ...openButton(url, "Open item"),
      ];
    default:
      return content satisfies never;
  }
};

const KIND_NOUN: Readonly<Record<UnfurlContent["_tag"], string>> = {
  List: "a todo list",
  Item: "a todo item",
};

export const genericUnfurl = (url: string): readonly Block[] => [
  meta("Avazal"),
  linkedTitle(linkUrl(url), "Shared from Avazal"),
];

export const unfurlBlocks = (
  subject: UnfurlSubject,
  view: UnfurlView
): readonly Block[] => {
  switch (view) {
    case "full":
      return contentBlocks(linkUrl(subject.url), subject.content);
    case "private_source":
      return [
        meta("Avazal"),
        {
          type: "section",
          block_id: "unfurl-private",
          text: markup(
            `${name(subject.sharerName ?? "Someone")} shared ${KIND_NOUN[subject.content._tag]} from a private channel at ${name(subject.workspaceName)}`,
            3000
          ),
        },
      ];
    case "generic":
      return genericUnfurl(subject.url);
    default:
      return view satisfies never;
  }
};

export interface UnfurlAudience {
  readonly posterId: string;
  readonly posting: string;
  readonly rosters: Rosters;
  readonly source: string;
}

const seenBy = (place: Place, memberId: string, homeOrg: string) =>
  isOpenInternal(place, homeOrg) ||
  place.members.some(({ id }) => id === memberId);

export const unfurlView = (audience: UnfurlAudience): UnfurlView => {
  const { homeOrg, places } = audience.rosters;
  const source = places.get(audience.source);
  const posting = places.get(audience.posting);
  if (
    source === undefined ||
    posting === undefined ||
    isShared(posting, homeOrg) ||
    !seenBy(source, audience.posterId, homeOrg)
  ) {
    return "generic";
  }
  if (canSee(source, posting, audience.rosters)) {
    return "full";
  }
  return source.kind === "channel" ? "generic" : "private_source";
};

export const unfurlCard = (subject: UnfurlSubject, audience: UnfurlAudience) =>
  unfurlBlocks(subject, unfurlView(audience));
