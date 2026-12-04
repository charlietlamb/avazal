import { MailStore } from "@avazal/mail/repositories/mail-store";
import {
  type MailHintSignal,
  MailHints,
} from "@avazal/mail/services/threads/mail-hints";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { MailHint } from "@avazal/schema/mail/api/events";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Match, Schema, Stream } from "effect";
import {
  latestPerKey,
  liveStream,
  type SessionState,
  sessionCheck,
  sseResponse,
} from "../../http/hint-stream";

const PAGE_SIZE = 500;
const COALESCE_WINDOW = "250 millis";
const COALESCE_LIMIT = 1024;

const encodeHint = Schema.encodeSync(MailHint);

const hintKey = Match.typeTags<MailHintSignal>()({
  Changed: ({ accountId }) => `Changed:${accountId}`,
  CalendarChanged: ({ accountId }) => `CalendarChanged:${accountId}`,
  ContactsChanged: () => "ContactsChanged",
  SharedChanged: ({ ref }) => `SharedChanged:${ref._tag}:${ref.id}`,
  Resync: () => "Resync",
});

const hintLine = Match.typeTags<MailHintSignal>()({
  Changed: ({ accountId, seq }) =>
    `data: ${JSON.stringify(encodeHint({ accountId, seq }))}`,
  CalendarChanged: ({ accountId }) =>
    `event: calendar.changed\ndata: ${JSON.stringify({ accountId })}`,
  ContactsChanged: () => "event: contacts.changed\ndata: {}",
  SharedChanged: ({ ref }) =>
    `event: shared.changed\ndata: ${JSON.stringify({ kind: ref._tag, id: ref.id })}`,
  Resync: () => "data: resync",
});

export const eventStream = (
  signals: Stream.Stream<MailHintSignal>,
  sessionState: Effect.Effect<SessionState>
) =>
  liveStream(
    signals.pipe(
      Stream.groupedWithin(COALESCE_LIMIT, COALESCE_WINDOW),
      Stream.mapConcat(latestPerKey(hintKey)),
      Stream.map(hintLine)
    ),
    sessionState
  );

export const MailEventsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "mailEvents",
  (handlers) =>
    Effect.gen(function* () {
      const hints = yield* MailHints;
      const store = yield* MailStore;

      return handlers
        .handle("stream", () =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const sessionState = yield* sessionCheck(member);
            const body = Stream.unwrapScoped(
              Effect.map(hints.subscribe(member), (signals) =>
                eventStream(signals, sessionState)
              )
            );
            return yield* sseResponse(body, sessionState);
          }).pipe(Effect.withSpan("MailEvents.stream"))
        )
        .handle("heads", () =>
          Effect.flatMap(CurrentMember, store.eventHeads).pipe(
            Effect.withSpan("MailEvents.heads")
          )
        )
        .handle("list", ({ urlParams }) =>
          Effect.gen(function* () {
            const events = yield* store.eventsAfter(
              yield* CurrentMember,
              urlParams.accountId,
              urlParams.after,
              PAGE_SIZE
            );
            if (!events) {
              return yield* new HttpApiError.NotFound();
            }
            return { events };
          }).pipe(
            Effect.withSpan("MailEvents.list"),
            Effect.annotateLogs({ accountId: urlParams.accountId })
          )
        );
    })
);
