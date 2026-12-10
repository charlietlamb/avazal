import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import type { AppBlock } from "@/chat/app-content/app-content";

export const standaloneLink = (inlines: readonly Inline[]) => {
  const [link, ...rest] = inlines.filter(
    (inline) => inline._tag !== "Text" || inline.text.trim() !== ""
  );
  return rest.length === 0 && link?._tag === "Link" ? link : null;
};

const claudeLink = ({ blocks }: RichText) => {
  const [section] = blocks;
  if (blocks.length !== 1 || section?._tag !== "Section") {
    return null;
  }
  const link = standaloneLink(section.inlines);
  if (!(link?.text?.trim() && URL.canParse(link.url))) {
    return null;
  }
  const url = new URL(link.url);
  return url.protocol === "https:" && url.hostname === "claude.ai"
    ? { link, url }
    : null;
};

export const claudeUnfurl = (blocks: readonly AppBlock[]) => {
  const [card] = blocks;
  if (
    blocks.length !== 1 ||
    card?.kind !== "card" ||
    card.image !== null ||
    card.body.blocks.length > 0 ||
    card.subtext.blocks.length > 0
  ) {
    return null;
  }
  const title = claudeLink(card.title);
  const source = claudeLink(card.subtitle);
  return title !== null && source?.link.text?.trim() === "Doc in Claude"
    ? { card, title, source }
    : null;
};
