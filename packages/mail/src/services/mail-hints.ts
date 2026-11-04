import { DatabaseConfig, listenUrl } from "@avazal/db/config";
import type { Session } from "@avazal/schema/principal";
import {
  Context,
  Deferred,
  Effect,
  Layer,
  Option,
  PubSub,
  Redacted,
  Runtime,
  Schedule,
  type Scope,
  Stream,
} from "effect";
import { Client } from "pg";
import { decodeHintPayload, type HintPayload } from "../domain/hint-payload";
import { MAIL_EVENTS_CHANNEL } from "../repositories/events";

export type MailHintSignal =
  | {
      readonly _tag: "Changed";
      readonly accountId: string;
      readonly seq: number;
    }
  | { readonly _tag: "CalendarChanged"; readonly accountId: string }
  | { readonly _tag: "ContactsChanged" }
  | { readonly _tag: "Resync" };

type Published = HintPayload | { readonly _tag: "Resync" };

const RESYNC: Published = { _tag: "Resync" };

const HINT_BUFFER = 1024;

export interface MailHintsShape {
  readonly subscribe: (
    viewer: Session
  ) => Effect.Effect<Stream.Stream<MailHintSignal>, never, Scope.Scope>;
}

export class MailHints extends Context.Tag("@avazal/mail/MailHints")<
  MailHints,
  MailHintsShape
>() {}

export const MailHintsLive = Layer.scoped(
  MailHints,
  Effect.gen(function* () {
    const config = yield* DatabaseConfig;
    const hub = yield* PubSub.sliding<Published>(HINT_BUFFER);
    const runtime = yield* Effect.runtime<never>();
    const listening = yield* Deferred.make<void>();
    const publish = (payload: string | undefined) =>
      Runtime.runFork(runtime)(
        Option.match(decodeHintPayload(payload), {
          onNone: () =>
            Effect.logWarning("mail hint dropped").pipe(
              Effect.annotateLogs({ channel: MAIL_EVENTS_CHANNEL })
            ),
          onSome: (hint) => Effect.asVoid(PubSub.publish(hub, hint)),
        })
      );

    const listen = Effect.acquireRelease(
      Effect.promise(async () => {
        const client = new Client({
          connectionString: Redacted.value(listenUrl(config.url)),
        });
        await client.connect();
        client.on("notification", (message) => publish(message.payload));
        await client.query(`LISTEN ${MAIL_EVENTS_CHANNEL}`);
        return client;
      }),
      (client) => Effect.promise(() => client.end()).pipe(Effect.ignore)
    ).pipe(
      Effect.tap(() =>
        Effect.flatMap(Deferred.succeed(listening, undefined), (first) =>
          first ? Effect.void : PubSub.publish(hub, RESYNC)
        )
      ),
      Effect.flatMap((client) =>
        Effect.async<never, Error>((resume) => {
          client.on("error", (error) => resume(Effect.fail(error)));
          client.on("end", () => resume(Effect.fail(new Error("ended"))));
        })
      ),
      Effect.scoped
    );

    yield* Effect.forkScoped(
      listen.pipe(
        Effect.tapError(() => Effect.logWarning("mail hint listener lost")),
        Effect.retry(Schedule.spaced("1 second"))
      )
    );
    yield* Deferred.await(listening);

    return MailHints.of({
      subscribe: (viewer) =>
        Effect.map(PubSub.subscribe(hub), (queue) =>
          Stream.fromQueue(queue).pipe(
            Stream.filterMap((hint): Option.Option<MailHintSignal> => {
              if (!("organizationId" in hint)) {
                return Option.some(hint);
              }
              if (
                hint.organizationId !== viewer.organizationId ||
                hint.userId !== viewer.userId
              ) {
                return Option.none();
              }
              if ("seq" in hint) {
                return Option.some({
                  _tag: "Changed",
                  accountId: hint.accountId,
                  seq: hint.seq,
                });
              }
              return Option.some(
                hint.kind === "contacts"
                  ? { _tag: "ContactsChanged" }
                  : { _tag: "CalendarChanged", accountId: hint.accountId }
              );
            })
          )
        ).pipe(Effect.withSpan("MailHints.subscribe")),
    });
  })
);
