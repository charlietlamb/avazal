import type { Block } from "@avazal/schema/slack/blocks";
import { Array as Arr } from "effect";

const ELLIPSIS = "…";
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

const escapeGrapheme = (segment: string) =>
  segment.replace(/[&<>]/g, (character) => ESCAPES[character] ?? character);

const clipPieces = (pieces: readonly string[], max: number) => {
  const totals = Arr.scan(pieces, 0, (total, piece) => total + piece.length);
  if ((totals.at(-1) ?? 0) <= max) {
    return pieces.join("");
  }
  const budget = max - ELLIPSIS.length;
  const kept = totals.findLastIndex((total) => total <= budget);
  return `${pieces.slice(0, kept).join("").trimEnd()}${ELLIPSIS}`;
};

const segmentsOf = (value: string) =>
  Array.from(graphemes.segment(value), ({ segment }) => segment);

export const clip = (value: string, max: number) =>
  clipPieces(segmentsOf(value), max);

export const escapedClip = (value: string, max: number) =>
  clipPieces(segmentsOf(value).map(escapeGrapheme), max);

export const encodedClip = (value: string, max: number) => {
  const pieces = segmentsOf(value).map(encodeURIComponent);
  const totals = Arr.scan(pieces, 0, (total, piece) => total + piece.length);
  return pieces
    .slice(
      0,
      totals.findLastIndex((total) => total <= max)
    )
    .join("");
};

export const escaped = (value: string) =>
  segmentsOf(value).map(escapeGrapheme).join("");

const LINK_BREAKERS = /[\s|<>]/;

export const linkUrl = (value: string) => {
  if (!URL.canParse(value)) {
    return;
  }
  const { href, protocol } = new URL(value);
  return protocol === "https:" && !LINK_BREAKERS.test(href) ? href : undefined;
};

export const linked = (href: string, label: string) =>
  `<${escaped(href)}|${label}>`;

export const markup = (value: string, max: number) => ({
  type: "mrkdwn" as const,
  text: clip(value, max),
});

export const plain = (value: string, max: number) => ({
  type: "plain_text" as const,
  text: clip(value.trim() === "" ? " " : value, max),
  emoji: true,
});

export const mrkdwn = (value: string, max: number) => ({
  type: "mrkdwn" as const,
  text: escapedClip(value.trim() === "" ? " " : value, max),
});

const NAME_MAX = 80;

export const name = (value: string) => escapedClip(value.trim(), NAME_MAX);

export const section = (blockId: string, text: string) => ({
  type: "section" as const,
  block_id: blockId,
  text: markup(text, 3000),
});

export const note = (blockId: string, ...lines: readonly string[]): Block => ({
  type: "context",
  block_id: blockId,
  elements: lines.map((line) => markup(line, 2000)),
});
