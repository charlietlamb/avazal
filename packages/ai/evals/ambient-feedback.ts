import { Database } from "@avazal/db/client";
import { ambientFeedback } from "@avazal/db/schema";
import { MessageType } from "@avazal/schema/ambient/classification";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { and, eq, inArray } from "drizzle-orm";
import { Array as Arr, Effect, Option, Schema } from "effect";
import {
  type ChatArrival,
  ChatArrivals,
} from "../src/repositories/ambient/chat-arrivals";
import type { AmbientCase, AmbientPlace } from "./ambient-case";

interface FeedbackRow {
  readonly conversationId: string;
  readonly kind: string;
  readonly messageId: string;
  readonly value: string | null;
}

const decodeType = Schema.decodeUnknownOption(MessageType);

const placeOf = (arrival: ChatArrival, messageId: string): AmbientPlace => {
  if (arrival.place.direct) {
    return "dm";
  }
  return arrival.threadId === messageId ? "channel" : "thread";
};

export const feedbackExpectation = (rows: readonly FeedbackRow[]) => {
  const corrected = Arr.last(
    Arr.filterMap(rows, (row) =>
      row.kind === "corrected" ? decodeType(row.value) : Option.none()
    )
  );
  return {
    ...Option.match(corrected, {
      onNone: () => ({}),
      onSome: (type) => ({ type }),
    }),
    ...(rows.some((row) => row.kind === "not_ask")
      ? { asksAction: false }
      : {}),
  };
};

export const feedbackCases = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const arrivals = yield* ChatArrivals;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          conversationId: ambientFeedback.conversationId,
          messageId: ambientFeedback.messageId,
          kind: ambientFeedback.kind,
          value: ambientFeedback.value,
        })
        .from(ambientFeedback)
        .where(
          and(
            eq(ambientFeedback.organizationId, organizationId),
            eq(ambientFeedback.messageSource, "chat"),
            inArray(ambientFeedback.kind, ["corrected", "not_ask"])
          )
        )
        .orderBy(ambientFeedback.createdAt)
    );
    const byMessage = Arr.groupBy(
      rows,
      (row) => `${row.conversationId}:${row.messageId}`
    );
    const cases = yield* Effect.forEach(Object.values(byMessage), (group) => {
      const [first] = group;
      const messageId = toExternalId(first.messageId);
      return Effect.map(
        arrivals.load({
          _tag: "ClassifyChat",
          organizationId,
          conversationId: toConversationId(first.conversationId),
          messageId,
        }),
        Option.map(
          (arrival): AmbientCase => ({
            id: `feedback:${first.conversationId}:${first.messageId}`,
            text: arrival.text,
            place: placeOf(arrival, messageId),
            author: arrival.author.kind,
            shared: arrival.place.shared,
            expected: feedbackExpectation(group),
          })
        )
      );
    });
    return Arr.getSomes(cases);
  }).pipe(Effect.withSpan("AmbientEval.feedbackCases"));
