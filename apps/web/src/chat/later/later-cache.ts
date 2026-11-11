import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  type LaterCounts,
  type LaterItem,
  type LaterKey,
  type LaterPage,
  LaterState,
} from "@avazal/schema/chat/messages/saved";

import { messageKeyOf, sameMessageKey } from "@/chat/messages/message-key";

export const LATER_STATES = LaterState.literals;

export interface LaterPatch {
  readonly remindAt?: Date | null;
  readonly state?: LaterState;
}

export type LaterChange =
  | {
      readonly kind: "save";
      readonly message: ChatMessage;
      readonly savedAt: Date;
    }
  | { readonly kind: "set"; readonly key: LaterKey; readonly patch: LaterPatch }
  | { readonly kind: "remove"; readonly key: LaterKey }
  | { readonly kind: "server"; readonly item: LaterItem };

const changeKey = (change: LaterChange): LaterKey => {
  switch (change.kind) {
    case "save":
      return messageKeyOf(change.message);
    case "server":
      return change.item;
    default:
      return change.key;
  }
};

export const findLater = (
  pages: readonly (LaterPage | undefined)[],
  key: LaterKey
) =>
  pages
    .flatMap((page) => page?.items ?? [])
    .find((item) => sameMessageKey(item, key));

const nextLater = (
  previous: LaterItem | undefined,
  change: LaterChange
): LaterItem | null => {
  switch (change.kind) {
    case "save":
      return (
        previous ?? {
          ...messageKeyOf(change.message),
          state: "in_progress",
          source: "avazal",
          remindAt: null,
          savedAt: change.savedAt,
          message: change.message,
        }
      );
    case "set":
      return previous === undefined ? null : { ...previous, ...change.patch };
    case "server":
      return {
        ...change.item,
        message: change.item.message ?? previous?.message ?? null,
      };
    default:
      return null;
  }
};

const shifted = (
  counts: LaterCounts,
  previous: LaterItem | undefined,
  next: LaterItem | null
): LaterCounts => {
  const delta = (state: LaterState) =>
    (next?.state === state ? 1 : 0) - (previous?.state === state ? 1 : 0);
  return {
    in_progress: Math.max(0, counts.in_progress + delta("in_progress")),
    archived: Math.max(0, counts.archived + delta("archived")),
    completed: Math.max(0, counts.completed + delta("completed")),
  };
};

interface Move {
  readonly key: LaterKey;
  readonly next: LaterItem | null;
  readonly previous: LaterItem | undefined;
}

const placed = (
  items: readonly LaterItem[],
  state: LaterState,
  { key, next, previous }: Move
): readonly LaterItem[] => {
  const others = items.filter((item) => !sameMessageKey(item, key));
  if (next === null || next.state !== state) {
    return others;
  }
  return previous?.state === state && others.length < items.length
    ? items.map((item) => (sameMessageKey(item, key) ? next : item))
    : [next, ...others];
};

const patchLaterPage = (
  page: LaterPage,
  state: LaterState,
  move: Move
): LaterPage => ({
  ...page,
  items: placed(page.items, state, move),
  counts: shifted(page.counts, move.previous, move.next),
});

export type LaterPages = Partial<Record<LaterState, LaterPage>>;

const laterMove = (pages: LaterPages, change: LaterChange): Move => {
  const key = changeKey(change);
  const previous = findLater(Object.values(pages), key);
  return { key, previous, next: nextLater(previous, change) };
};

export const applyLater = (
  pages: LaterPages,
  change: LaterChange
): LaterPages => {
  const move = laterMove(pages, change);
  const result: LaterPages = {};
  for (const state of LATER_STATES) {
    const page = pages[state];
    if (page !== undefined) {
      result[state] = patchLaterPage(page, state, move);
    }
  }
  return result;
};
