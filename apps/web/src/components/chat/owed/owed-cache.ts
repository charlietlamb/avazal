import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { OwedItem, OwedPage } from "@avazal/schema/assistant/owed";
import type { InfiniteData } from "@tanstack/react-query";

export type OwedPages = InfiniteData<OwedPage, unknown>;

export const sameAsk = (a: MessageRef, b: MessageRef) =>
  a.conversationId === b.conversationId && a.id === b.id;

export const owedItems = (pages: OwedPages | undefined): readonly OwedItem[] =>
  pages?.pages.flatMap(({ items }) => items) ?? [];

export const withoutAsk = (
  pages: OwedPages | undefined,
  ref: MessageRef
): OwedPages | undefined =>
  pages === undefined
    ? undefined
    : {
        ...pages,
        pages: pages.pages.map((page) => ({
          ...page,
          items: page.items.filter((item) => !sameAsk(item.ref, ref)),
        })),
      };
