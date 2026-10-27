import type { DraftId, Gap, ReplyRequest } from "@avazal/schema/mail-ai";
import { plural } from "@avazal/ui/lib/plural";

export type DraftSegment =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "gap"; readonly gap: Gap; readonly value: string };

export type ReplyContent = Omit<ReplyRequest, "attachments" | "recipients">;

export type SendCheck =
  | { readonly kind: "ready"; readonly reply: ReplyContent }
  | { readonly kind: "blocked"; readonly gapId: number }
  | { readonly kind: "stale" }
  | { readonly kind: "empty" };

export interface SendTarget {
  readonly draftId: DraftId;
  readonly stale: boolean;
}

const GAP_TOKEN = /\{\{gap:(\d+)\}\}/g;

const gapToken = (id: number) => `{{gap:${id}}}`;

const text = (value: string): DraftSegment => ({ kind: "text", text: value });

export const parseDraftBody = (
  body: string,
  gaps: readonly Gap[]
): readonly DraftSegment[] => {
  const byId = new Map(gaps.map((gap) => [gap.id, gap]));
  const segments: DraftSegment[] = [];
  let cursor = 0;
  for (const match of body.matchAll(GAP_TOKEN)) {
    const gap = byId.get(Number(match[1]));
    if (gap) {
      segments.push(text(body.slice(cursor, match.index)));
      segments.push({ kind: "gap", gap, value: "" });
      cursor = match.index + match[0].length;
    }
  }
  segments.push(text(body.slice(cursor)));
  return segments.filter(
    (segment) => segment.kind === "gap" || segment.text.length > 0
  );
};

const isFilled = (value: string) => value.trim().length > 0;

const gapSegments = (segments: readonly DraftSegment[]) =>
  segments.filter(
    (segment): segment is Extract<DraftSegment, { kind: "gap" }> =>
      segment.kind === "gap"
  );

const gapIds = (segments: readonly DraftSegment[]) =>
  gapSegments(segments).map((segment) => segment.gap.id);

export const emptyGapIds = (segments: readonly DraftSegment[]) =>
  gapSegments(segments)
    .filter((segment) => !isFilled(segment.value))
    .map((segment) => segment.gap.id);

export const writtenBody = (segments: readonly DraftSegment[]) =>
  segments
    .map((segment) => (segment.kind === "text" ? segment.text : segment.value))
    .join("");

export const savedBody = (segments: readonly DraftSegment[]) =>
  segments
    .map((segment) => {
      if (segment.kind === "text") {
        return segment.text;
      }
      return isFilled(segment.value) ? segment.value : gapToken(segment.gap.id);
    })
    .join("");

const gapValues = (segments: readonly DraftSegment[]) =>
  Object.fromEntries(
    gapSegments(segments).map((segment) => [
      String(segment.gap.id),
      segment.value,
    ])
  );

export const sendCheck = (
  segments: readonly DraftSegment[],
  target: SendTarget
): SendCheck => {
  if (target.stale) {
    return { kind: "stale" };
  }
  const [firstEmpty] = emptyGapIds(segments);
  if (firstEmpty !== undefined) {
    return { kind: "blocked", gapId: firstEmpty };
  }
  const body = writtenBody(segments).trim();
  if (body.length === 0) {
    return { kind: "empty" };
  }
  return {
    kind: "ready",
    reply: { draftId: target.draftId, body, gapValues: gapValues(segments) },
  };
};

export const sendBlockedReason = (segments: readonly DraftSegment[]) => {
  const count = emptyGapIds(segments).length;
  if (count === 0) {
    return null;
  }
  return `Fill ${plural(count, "gap")} to send`;
};

export const nextEmptyGap = (
  segments: readonly DraftSegment[],
  current: number | null
): number | null => {
  const ids = gapIds(segments);
  const empty = new Set(emptyGapIds(segments));
  const start = current === null ? -1 : ids.indexOf(current);
  const ordered = [...ids.slice(start + 1), ...ids.slice(0, start + 1)];
  return ordered.find((id) => empty.has(id) && id !== current) ?? null;
};

export const tabTarget = (
  segments: readonly DraftSegment[],
  current: number | null,
  following: readonly number[]
): number | null => {
  if (current !== null) {
    return nextEmptyGap(segments, current);
  }
  const empty = emptyGapIds(segments);
  return empty.find((id) => following.includes(id)) ?? empty[0] ?? null;
};

const PARAGRAPH_BREAK = "\n\n";

export const draftParagraphs = (
  segments: readonly DraftSegment[]
): readonly (readonly DraftSegment[])[] => {
  let current: DraftSegment[] = [];
  const paragraphs: DraftSegment[][] = [current];
  for (const segment of segments) {
    if (segment.kind === "gap") {
      current.push(segment);
      continue;
    }
    segment.text.split(PARAGRAPH_BREAK).forEach((part, index) => {
      if (index > 0) {
        current = [];
        paragraphs.push(current);
      }
      if (part.length > 0) {
        current.push(text(part));
      }
    });
  }
  return paragraphs;
};

export const draftTagLabel = (gaps: number) => {
  if (gaps <= 0) {
    return { tag: "Draft", gaps: null };
  }
  return { tag: "Draft", gaps: plural(gaps, "gap") };
};
