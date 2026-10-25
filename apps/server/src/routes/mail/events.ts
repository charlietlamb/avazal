import { type MailHintSignal, MailHints } from "@avazal/mail/mail-hints";
import { MailStore } from "@avazal/mail/mail-store";
import { CurrentSession } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect, Match, Stream } from "effect";
import {
  type HintFormat,
  hintStream,
  sessionCheck,
  sseResponse,
} from "../../http/hint-stream";

const PAGE_SIZE = 500;

const MAIL_HINTS: HintFormat<MailHintSignal> = {
  key: Match.typeTags<MailHintSignal>()({
    Changed: ({ accountId }) => `Changed:${accountId}`,
    CalendarChanged: ({ accountId }) => `CalendarChanged:${accountId}`,
    ContactsChanged: () => "ContactsChanged",
    Resync: () => "Resync",
  }),
  line: Match.typeTags<MailHintSignal>()({
    Changed: ({ accountId, seq }) =>
      `data: ${JSON.stringify({ accountId, seq })}`,
    CalendarChanged: ({ accountId }) =>
      `event: calendar.changed\ndata: ${JSON.stringify({ accountId })}`,
    ContactsChanged: () => "event: contacts.changed\ndata: {}",
    Resync: () => "data: resync",
  }),
};

export const eventStream = (
  signals: Stream.Stream<MailHintSignal>,
  sessionValid: Effect.Effect<boolean>
) => hintStream(signals, MAIL_HINTS, sessionValid);

export const streamEvents = () =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const hints = yield* MailHints;
    const sessionValid = yield* sessionCheck(session.userId);
    const body = Stream.unwrapScoped(
      Effect.map(hints.subscribe(session.organizationId), (signals) =>
        eventStream(
          signals.pipe(
            Stream.filter(
              (signal) =>
                signal._tag !== "ContactsChanged" ||
                signal.userId === session.userId
            )
          ),
          sessionValid
        )
      )
    );
    return sseResponse(body);
  }).pipe(Effect.withSpan("MailEvents.stream"));

interface ListRequest {
  readonly urlParams: { readonly accountId: string; readonly after: number };
}

export const listEvents = ({ urlParams }: ListRequest) =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const events = yield* (yield* MailStore).eventsAfter(
      session,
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
  );
