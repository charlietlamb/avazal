import { EMOJI_COLUMNS } from "@/components/chat/emoji/emoji-grid-nav";

export const EMOJI_HEADING_PX = 28;
const EMOJI_ROW_PX = 33;

export interface EmojiSection {
  readonly label: string;
  readonly names: readonly string[];
  readonly tab: string;
}

export type EmojiRow =
  | {
      readonly kind: "heading";
      readonly label: string;
      readonly offset: number;
      readonly section: number;
      readonly tab: string;
    }
  | {
      readonly kind: "emoji";
      readonly names: readonly string[];
      readonly offset: number;
      readonly section: number;
      readonly start: number;
    };

export const emojiRowSize = (row: EmojiRow | undefined) =>
  row?.kind === "heading" ? EMOJI_HEADING_PX : EMOJI_ROW_PX;

export const emojiRows = (
  sections: readonly EmojiSection[]
): readonly EmojiRow[] => {
  const rows: EmojiRow[] = [];
  let offset = 0;
  let start = 0;
  for (const [section, { label, names, tab }] of sections.entries()) {
    rows.push({ kind: "heading", label, offset, section, tab });
    offset += EMOJI_HEADING_PX;
    for (let at = 0; at < names.length; at += EMOJI_COLUMNS) {
      rows.push({
        kind: "emoji",
        names: names.slice(at, at + EMOJI_COLUMNS),
        offset,
        section,
        start: start + at,
      });
      offset += EMOJI_ROW_PX;
    }
    start += names.length;
  }
  return rows;
};

export const headingAt = (rows: readonly EmojiRow[], scrollTop: number) =>
  rows.findLast((row) => row.kind === "heading" && row.offset <= scrollTop);

export const rowOfEmoji = (rows: readonly EmojiRow[], index: number) =>
  rows.findIndex(
    (row) =>
      row.kind === "emoji" &&
      index >= row.start &&
      index < row.start + row.names.length
  );

export const sectionSizes = (rows: readonly EmojiRow[]) => {
  const sizes: number[] = [];
  for (const row of rows) {
    if (row.kind === "heading") {
      sizes.push(0);
    } else {
      sizes[row.section] = (sizes[row.section] ?? 0) + row.names.length;
    }
  }
  return sizes;
};
