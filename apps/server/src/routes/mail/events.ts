import { MailHints } from "@avazal/mail/mail-hints";
import { MailStore } from "@avazal/mail/mail-store";
import { CurrentSession } from "@avazal/schema/mail";
import { HttpApiError, HttpServerResponse } from "@effect/platform";
import { Effect, Stream } from "effect";

const PAGE_SIZE = 500;
const HEARTBEAT = "25 seconds";

const sse = (line: string) => `${line}\n\n`;

export const streamEvents = () =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const hints = yield* MailHints;
    const body = Stream.unwrapScoped(
      Effect.map(hints.subscribe(session.organizationId), (subscribed) =>
        Stream.make(sse(": connected")).pipe(
          Stream.concat(
            Stream.merge(
              subscribed.pipe(
                Stream.map((hint) => sse(`data: ${JSON.stringify(hint)}`))
              ),
              Stream.tick(HEARTBEAT).pipe(Stream.map(() => sse(": ping")))
            )
          )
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
      session.organizationId,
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
