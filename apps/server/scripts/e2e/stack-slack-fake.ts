import {
  makeSlackFake,
  SlackFake,
  type SlackFakeShape,
} from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { Console, Effect, Layer } from "effect";

const FAKE_PORT = Number(process.argv[2] ?? 3079);
const CONTROL_PORT = Number(process.argv[3] ?? 3080);

const RANDOM = "C0RANDOM";

type Run = <A>(effect: Effect.Effect<A, never, SlackFake>) => Promise<A>;

interface ControlInput {
  readonly fake: SlackFakeShape;
  readonly request: Request;
  readonly run: Run;
  readonly url: URL;
}

const ROUTES: Readonly<
  Record<string, ((input: ControlInput) => Promise<unknown>) | undefined>
> = {
  "GET /healthz": async () => "ok",
  "GET /requests": ({ fake, run }) => run(fake.requests()),
  "GET /scheduled": ({ fake, run }) => run(fake.scheduled()),
  "GET /members": async ({ fake, run, url }) => {
    const conversation = await run(
      fake.conversation(url.searchParams.get("channel") ?? "")
    );
    return conversation === undefined ? null : [...conversation.members];
  },
  "GET /message": async ({ fake, run, url }) =>
    (await run(
      fake.message(
        url.searchParams.get("channel") ?? "",
        url.searchParams.get("ts") ?? ""
      )
    )) ?? null,
  "POST /token": async ({ fake, request, run }) => {
    const { user } = (await request.json()) as { readonly user: string };
    return run(fake.grantToken(user));
  },
  "POST /post": async ({ fake, request, run }) => {
    const input = (await request.json()) as {
      readonly channel: string;
      readonly text: string;
      readonly threadTs?: string;
      readonly user: string;
    };
    const posted = await run(fake.post(input));
    return { channel: posted.channel, ts: posted.ts };
  },
};

const seed = Effect.gen(function* () {
  const fake = yield* SlackFake;
  yield* fake.addConversation({
    id: RANDOM,
    kind: "public_channel",
    name: "random",
    members: [DEFAULT_WORKSPACE.bob],
    purpose: "Off-topic chatter",
  });
  yield* fake.post({
    channel: RANDOM,
    user: DEFAULT_WORKSPACE.bob,
    text: "Anyone up for lunch?",
  });
});

const program = Effect.gen(function* () {
  const fake = yield* SlackFake;
  const runtime = yield* Effect.runtime<SlackFake>();
  const run: Run = (effect) =>
    Effect.runPromise(effect.pipe(Effect.provide(runtime.context)));
  yield* seed;
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: CONTROL_PORT,
        fetch: async (request) => {
          const url = new URL(request.url);
          const route = ROUTES[`${request.method} ${url.pathname}`];
          if (route === undefined) {
            return new Response("not found", { status: 404 });
          }
          return Response.json(await route({ fake, request, run, url }));
        },
      })
    ),
    (server) => Effect.promise(() => server.stop(true))
  );
  yield* Console.log(`fake slack ${fake.baseUrl} control=${CONTROL_PORT}`);
  return yield* Effect.never;
});

Effect.runPromise(
  program.pipe(
    Effect.provide(
      Layer.scoped(SlackFake, makeSlackFake({ port: FAKE_PORT })).pipe(
        Layer.orDie
      )
    ),
    Effect.scoped
  )
);
