import type { OwedGroup } from "@avazal/schema/assistant/owed";
import type { PageRequest } from "@avazal/schema/public/page";
import { DateTime, Effect } from "effect";
import { delegateWith } from "../delegate";
import { type Key, openPage } from "../page";
import { askItem } from "./ask-ids";

type OwedListInput = PageRequest & { readonly group?: OwedGroup };

const cursorOf = (key: Key | undefined) =>
  key === undefined
    ? {}
    : {
        cursor: {
          askedAt: DateTime.unsafeMake(Number(key[0])),
          messageId: String(key[1]),
        },
      };

export const owedList = (input: OwedListInput) =>
  Effect.gen(function* () {
    const pager = yield* openPage("asks.list", input);
    return yield* delegateWith(
      (api) =>
        api.assistant.owed({
          urlParams: {
            ...(input.group === undefined ? {} : { group: input.group }),
            ...cursorOf(pager.after),
          },
        }),
      (found) => {
        const page = pager.page(
          found.items,
          (item) => [DateTime.toEpochMillis(item.askedAt), item.ref.id],
          found.next !== undefined
        );
        return {
          nextCursor: page.nextCursor,
          items: page.items.map(({ ref, permalink, ...owed }) => ({
            ...owed,
            ...askItem(ref.conversationId, ref.id, permalink),
          })),
        };
      }
    );
  });
