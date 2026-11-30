import type { OwedGroup } from "@avazal/schema/assistant/owed";
import type { OwedMarkInput } from "@avazal/schema/public/assistant";
import type { PageRequest } from "@avazal/schema/public/page";
import { DateTime, Effect } from "effect";
import { delegateWith } from "../../delegate";
import { type Key, openPage } from "../../page";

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
    const pager = yield* openPage("owed.list", input);
    return yield* delegateWith(
      (api) =>
        api.assistant.owed({
          urlParams: {
            ...(input.group === undefined ? {} : { group: input.group }),
            ...cursorOf(pager.after),
          },
        }),
      (found) =>
        pager.page(
          found.items,
          (item) => [DateTime.toEpochMillis(item.askedAt), item.ref.id],
          found.next !== undefined
        )
    );
  }).pipe(Effect.withSpan("PublicAssistant.owed_list"));

export const owedMark = ({
  conversationId,
  messageId,
  ...mark
}: OwedMarkInput) =>
  delegateWith(
    (api) =>
      api.assistant.markOwed({
        path: { conversationId, messageId },
        payload: mark,
      }),
    () => ({})
  ).pipe(Effect.withSpan("PublicAssistant.owed_mark"));
