import {
  type Inline,
  plainText,
  type RichText,
  type RichTextBlock,
} from "@avazal/schema/chat-rich-text";

const URL_IN_TEXT = /https?:\/\/[^\s<>"]+/gi;

export const LINK_TAG = "has:link";

const inlinesOf = (block: RichTextBlock): readonly Inline[] =>
  block._tag === "List" ? block.items.flat() : block.inlines;

const linkUrls = (content: RichText) =>
  content.blocks
    .flatMap(inlinesOf)
    .flatMap((inline) => (inline._tag === "Link" ? [inline.url] : []));

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
};

export const linkTags = (content: RichText): readonly string[] => {
  const urls = [
    ...linkUrls(content),
    ...(plainText(content).match(URL_IN_TEXT) ?? []),
  ];
  if (urls.length === 0) {
    return [];
  }
  const hosts = new Set(
    urls.flatMap((url) => {
      const host = hostOf(url);
      return host === null || host === "" ? [] : [`domain:${host}`];
    })
  );
  return [LINK_TAG, ...hosts];
};
