import { DatabaseConfig } from "@avazal/db/config";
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
  Schema,
  Stream,
} from "effect";
import { Client } from "pg";
import { MAIL_EVENTS_CHANNEL } from "../repositories/events";

const Notification = Schema.parseJson(
  Schema.Struct({
    accountId: Schema.String,
    organizationId: Schema.String,
    seq: Schema.Number,
  })
);
type Notification = typeof Notification.Type;

const decodeNotification = Schema.decodeUnknownOption(Notification);

export interface MailHintsShape {
  readonly forOrganization: (
    organizationId: string
  ) => Stream.Stream<{ readonly accountId: string; readonly seq: number }>;
}

export class MailHints extends Context.Tag("@avazal/mail/MailHints")<
  MailHints,
  MailHintsShape
>() {}

export const MailHintsLive = Layer.scoped(
  MailHints,
  Effect.gen(function* () {
    const config = yield* DatabaseConfig;
    const hub = yield* PubSub.unbounded<Notification>();
    const runtime = yield* Effect.runtime<never>();
    const listening = yield* Deferred.make<void>();
    const publish = (payload: string | undefined) =>
      Option.match(decodeNotification(payload), {
        onNone: () => undefined,
        onSome: (hint) => Runtime.runFork(runtime)(PubSub.publish(hub, hint)),
      });

    const listen = Effect.acquireRelease(
      Effect.promise(async () => {
        const client = new Client({
          connectionString: Redacted.value(config.url),
        });
        await client.connect();
        client.on("notification", (message) => publish(message.payload));
        await client.query(`LISTEN ${MAIL_EVENTS_CHANNEL}`);
        return client;
      }),
      (client) => Effect.promise(() => client.end()).pipe(Effect.ignore)
    ).pipe(
      Effect.tap(() => Deferred.succeed(listening, undefined)),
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
      forOrganization: (organizationId) =>
        Stream.fromPubSub(hub).pipe(
          Stream.filter((hint) => hint.organizationId === organizationId),
          Stream.map(({ accountId, seq }) => ({ accountId, seq }))
        ),
    });
  })
);
