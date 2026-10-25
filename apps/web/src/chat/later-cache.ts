import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  type LaterCounts,
  type LaterItem,
  type LaterKey,
  type LaterPage,
  LaterState,
} from "@avazal/schema/chat-saved";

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

export const laterKeyOf = (message: ChatMessage): LaterKey => ({
  conversationId: message.conversationId,
  messageId: message.id,
});

const changeKey = (change: LaterChange): LaterKey => {
  switch (change.kind) {
    case "save":
      return laterKeyOf(change.message);
    case "server":
      return change.item;
    default:
      return change.key;
  }
};

const sameKey = (left: LaterKey, right: LaterKey) =>
  left.conversationId === right.conversationId &&
  left.messageId === right.messageId;

export const findLater = (
  pages: readonly (LaterPage | undefined)[],
  key: LaterKey
) =>
  pages.flatMap((page) => page?.items ?? []).find((item) => sameKey(item, key));

export const nextLater = (
  previous: LaterItem | undefined,
  change: LaterChange
): LaterItem | null => {
  switch (change.kind) {
    case "save":
      return (
        previous ?? {
          ...laterKeyOf(change.message),
          state: "in_progress",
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
  const others = items.filter((item) => !sameKey(item, key));
  if (next === null || next.state !== state) {
    return others;
  }
  return previous?.state === state && others.length < items.length
    ? items.map((item) => (sameKey(item, key) ? next : item))
    : [next, ...others];
};

export const patchLaterPage = (
  page: LaterPage,
  state: LaterState,
  move: Move
): LaterPage => ({
  ...page,
  items: placed(page.items, state, move),
  counts: shifted(page.counts, move.previous, move.next),
});

export type LaterPages = Partial<Record<LaterState, LaterPage>>;

export const laterMove = (pages: LaterPages, change: LaterChange): Move => {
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
