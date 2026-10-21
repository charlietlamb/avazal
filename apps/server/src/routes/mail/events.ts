import { Auth } from "@avazal/auth";
import { type MailHintSignal, MailHints } from "@avazal/mail/mail-hints";
import { MailStore } from "@avazal/mail/mail-store";
import { CurrentSession } from "@avazal/schema/mail";
import {
  HttpApiError,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Chunk, Effect, Match, Stream } from "effect";

const PAGE_SIZE = 500;
const HEARTBEAT = "25 seconds";
const COALESCE_WINDOW = "250 millis";
const COALESCE_LIMIT = 1024;
const RECONNECT_MS = 3000;

const coalesceKey = Match.typeTags<MailHintSignal>()({
  Changed: ({ accountId }) => `Changed:${accountId}`,
  CalendarChanged: ({ accountId }) => `CalendarChanged:${accountId}`,
  ContactsChanged: () => "ContactsChanged",
  Resync: () => "Resync",
});

const latestPerAccount = (signals: Chunk.Chunk<MailHintSignal>) => [
  ...new Map(
    Chunk.toReadonlyArray(signals).map((signal) => [
      coalesceKey(signal),
      signal,
    ])
  ).values(),
];

const hintLine = Match.typeTags<MailHintSignal>()({
  Changed: ({ accountId, seq }) =>
    `data: ${JSON.stringify({ accountId, seq })}`,
  CalendarChanged: ({ accountId }) =>
    `event: calendar.changed\ndata: ${JSON.stringify({ accountId })}`,
  ContactsChanged: () => "event: contacts.changed\ndata: {}",
  Resync: () => "data: resync",
});

const sse = (line: string) => `${line}\n\n`;

export const eventStream = (
  signals: Stream.Stream<MailHintSignal>,
  sessionValid: Effect.Effect<boolean>
) =>
  Stream.make(sse(`: connected\nretry: ${RECONNECT_MS}`)).pipe(
    Stream.concat(
      Stream.merge(
        signals.pipe(
          Stream.groupedWithin(COALESCE_LIMIT, COALESCE_WINDOW),
          Stream.mapConcat(latestPerAccount),
          Stream.map((signal) => sse(hintLine(signal)))
        ),
        Stream.tick(HEARTBEAT).pipe(
          Stream.mapEffect(() => sessionValid),
          Stream.takeWhile(Boolean),
          Stream.map(() => sse(": ping"))
        ),
        { haltStrategy: "either" }
      )
    )
  );

export const streamEvents = () =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const hints = yield* MailHints;
    const auth = yield* Auth;
    const headers = new Headers(
      (yield* HttpServerRequest.HttpServerRequest).headers
    );
    const sessionValid = Effect.tryPromise(() =>
      auth.api.getSession({ headers })
    ).pipe(
      Effect.map((current) => current?.user.id === session.userId),
      Effect.orElseSucceed(() => false)
    );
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
    ).pipe(Stream.encodeText);
    return HttpServerResponse.stream(body, {
      contentType: "text/event-stream",
      headers: { "cache-control": "no-cache", "x-accel-buffering": "no" },
    });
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
