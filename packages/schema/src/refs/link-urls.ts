import {
  type Inline,
  plainText,
  type RichText,
  type RichTextBlock,
} from "../chat/messages/rich-text";
import { slackFileDeepLink } from "./parsers/slack";

const URL_IN_TEXT = /https?:\/\/[^\s<>"]+/gi;

const inlinesOf = (block: RichTextBlock): readonly Inline[] =>
  block._tag === "List" ? block.items.flat() : block.inlines;

export const richTextUrls = (content: RichText): readonly string[] => [
  ...content.blocks
    .flatMap(inlinesOf)
    .flatMap((inline) => (inline._tag === "Link" ? [inline.url] : [])),
  ...(plainText(content).match(URL_IN_TEXT) ?? []),
];

export const richTextRefUrls = (content: RichText): readonly string[] => [
  ...richTextUrls(content),
  ...content.blocks
    .flatMap(inlinesOf)
    .flatMap((inline) =>
      inline._tag === "Canvas" ? [slackFileDeepLink(inline.fileId)] : []
    ),
];
