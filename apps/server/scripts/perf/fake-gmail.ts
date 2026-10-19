import { GmailFake, makeGmailFake } from "@avazal/gmail-fake";
import { Clock, Console, Effect, Layer } from "effect";

const SEED = Number(process.argv[2] ?? 1000);
const CONTROL_PORT = Number(process.argv[3] ?? 4590);
const DAY_MS = 86_400_000;
const SPREAD_DAYS = 29;

const program = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const now = yield* Clock.currentTimeMillis;
  for (let index = 0; index < SEED; index += 1) {
    yield* fake.deliver({
      from: `sender${index % 50}@example.com`,
      subject: `Seeded ${index}`,
      text: `Seeded body ${index}`,
      internalDate:
        now - Math.floor(((index + 1) / SEED) * SPREAD_DAYS * DAY_MS),
      ...(index % 10 === 0 ? { labelIds: ["SENT"] } : {}),
    });
  }
  const runtime = yield* Effect.runtime<never>();
  const deliver = (subject: string) =>
    Effect.runPromise(
      fake
        .deliver({ from: "live@example.com", subject, text: subject })
        .pipe(Effect.provide(runtime.context))
    );
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: CONTROL_PORT,
        fetch: async (request) => {
          const subject =
            new URL(request.url).searchParams.get("subject") ?? "";
          const message = await deliver(subject);
          return Response.json({
            id: message.id,
            historyId: message.historyId,
            internalDate: message.internalDate,
          });
        },
      })
    ),
    (server) => Effect.promise(() => server.stop(true))
  );
  yield* Console.log(
    `fake gmail ${fake.baseUrl} seeded=${SEED} control=${CONTROL_PORT}`
  );
  return yield* Effect.never;
});

Effect.runPromise(
  program.pipe(
    Effect.provide(Layer.scoped(GmailFake, makeGmailFake("owner@example.com"))),
    Effect.scoped
  )
);
