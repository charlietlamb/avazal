import { Owed } from "@avazal/ambient/services/assistant/owed";
import type { ChatMessageRef } from "@avazal/schema/ambient/effects";
import type { OwedQuery } from "@avazal/schema/assistant/api";
import type { OwedMark } from "@avazal/schema/assistant/owed";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";

export const listOwed = (query: OwedQuery) =>
  Effect.gen(function* () {
    const owed = yield* Owed;
    return yield* owed.page(yield* CurrentMember, query);
  }).pipe(Effect.withSpan("AssistantApi.owed"));

export const markOwed = (path: ChatMessageRef, mark: OwedMark) =>
  Effect.gen(function* () {
    const owed = yield* Owed;
    yield* owed.mark(
      yield* CurrentMember,
      {
        source: "chat",
        conversationId: path.conversationId,
        id: path.messageId,
      },
      mark
    );
  }).pipe(Effect.withSpan("AssistantApi.markOwed"));
