import {
  type BroadcastRange,
  type Inline,
  plainText,
  type RichText,
  type RichTextBlock,
} from "@avazal/schema/chat-rich-text";
import { plural } from "@avazal/ui/lib/plural";

const SLASH_COMMAND = /^\/[a-z][\w-]*(?=\s|$)/i;

export const slashCommandOf = (content: RichText): string | null => {
  const first = content.blocks[0];
  if (first?._tag !== "Section") {
    return null;
  }
  return SLASH_COMMAND.exec(plainText({ blocks: [first] }))?.[0] ?? null;
};

const blockInlines = (block: RichTextBlock): readonly Inline[] =>
  block._tag === "List" ? block.items.flat() : block.inlines;

export const broadcastsOf = (content: RichText): readonly BroadcastRange[] => [
  ...new Set(
    content.blocks
      .flatMap(blockInlines)
      .flatMap((inline) => (inline._tag === "Broadcast" ? [inline.range] : []))
  ),
];

const WIDEST_FIRST: readonly BroadcastRange[] = ["everyone", "channel", "here"];

export const widestBroadcast = (
  ranges: readonly BroadcastRange[]
): BroadcastRange | null =>
  WIDEST_FIRST.find((range) => ranges.includes(range)) ?? null;

export const broadcastConfirmTitle = (
  range: BroadcastRange,
  memberCount: number | null,
  place: string
) =>
  memberCount === null
    ? `Send @${range} to everyone in ${place}?`
    : `Send @${range} to ${plural(memberCount, "person", "people")}?`;
