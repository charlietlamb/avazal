import { GmailFake, makeGmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { BunRuntime } from "@effect/platform-bun";
import { Clock, Console, Effect, Layer } from "effect";
import { serveControl } from "../e2e/control-server";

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
  yield* serveControl<never>(CONTROL_PORT, async (request, run) => {
    const subject = new URL(request.url).searchParams.get("subject") ?? "";
    const message = await run(
      fake.deliver({ from: "live@example.com", subject, text: subject })
    );
    return Response.json({
      id: message.id,
      historyId: message.historyId,
      internalDate: message.internalDate,
    });
  });
  yield* Console.log(
    `fake gmail ${fake.baseUrl} seeded=${SEED} control=${CONTROL_PORT}`
  );
  return yield* Effect.never;
});

BunRuntime.runMain(
  program.pipe(
    Effect.provide(Layer.scoped(GmailFake, makeGmailFake("owner@example.com"))),
    Effect.scoped
  )
);
