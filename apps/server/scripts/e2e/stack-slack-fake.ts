import {
  makeSlackFake,
  SlackFake,
  type SlackFakeShape,
} from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { Console, Duration, Effect, Layer } from "effect";

const FAKE_PORT = Number(process.argv[2] ?? 3079);
const CONTROL_PORT = Number(process.argv[3] ?? 3080);

const RANDOM = "C0RANDOM";
const PARTNER_TEAM = "T0PARTNER";
const SHARED_JOINED = "C0PARTNER";
const SHARED_UNJOINED = "C0OUTSIDE";

interface MembershipInput {
  readonly channel: string;
  readonly silent?: boolean;
  readonly user: string;
}

const changeMembership = async (
  { fake, request, run }: ControlInput,
  joined: boolean
) => {
  const input = (await request.json()) as MembershipInput;
  const membership = { channel: input.channel, user: input.user };
  await run(
    Effect.gen(function* () {
      yield* fake.setAutoEvents(input.silent !== true);
      yield* joined ? fake.join(membership) : fake.leave(membership);
      yield* fake.setAutoEvents(true);
    })
  );
  return "ok";
};

interface MediaRequest {
  readonly channel: string;
  readonly height: number;
  readonly mimeType: string;
  readonly name: string;
  readonly path: string;
  readonly text?: string;
  readonly thumb?: {
    readonly height: number;
    readonly kind: "image" | "video";
    readonly path: string;
    readonly width: number;
  };
  readonly user: string;
  readonly width: number;
}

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
  "GET /app-mentions": ({ fake, run }) => run(fake.appMentions()),
  "GET /replies": async ({ fake, run, url }) => {
    const conversation = await run(
      fake.conversation(url.searchParams.get("channel") ?? "")
    );
    return (
      conversation?.replies.get(url.searchParams.get("ts") ?? "") ?? []
    ).map((reply) => ({ user: reply.user, text: reply.text }));
  },
  "POST /agent": async ({ fake, request, run }) => {
    const input = (await request.json()) as {
      readonly id: string;
      readonly name: string;
      readonly reply: string;
    };
    await run(fake.addAgent(input));
    return "ok";
  },
  "POST /join": (input) => changeMembership(input, true),
  "POST /leave": (input) => changeMembership(input, false),
  "POST /token": async ({ fake, request, run }) => {
    const { user } = (await request.json()) as { readonly user: string };
    return run(fake.grantToken(user));
  },
  "POST /latency": async ({ fake, request, run }) => {
    const { apiMs, fileMs } = (await request.json()) as {
      readonly apiMs: number;
      readonly fileMs: number;
    };
    await run(fake.setLatency(Duration.millis(apiMs)));
    await run(fake.setFileLatency(Duration.millis(fileMs)));
    return { apiMs, fileMs };
  },
  "POST /media": async ({ fake, request, run }) => {
    const input = (await request.json()) as MediaRequest;
    const bytes = await Bun.file(input.path).arrayBuffer();
    const thumb = input.thumb;
    const shared = await run(
      fake.shareMedia(fake.baseUrl, {
        bytes,
        channel: input.channel,
        mimeType: input.mimeType,
        name: input.name,
        user: input.user,
        ...(input.text === undefined ? {} : { text: input.text }),
        ...(thumb === undefined
          ? {}
          : {
              preview: {
                width: input.width,
                height: input.height,
                thumb: {
                  ...thumb,
                  bytes: await Bun.file(thumb.path).arrayBuffer(),
                  mimeType: "image/jpeg",
                },
              },
            }),
      })
    );
    return { channel: shared.channel, fileId: shared.fileId, ts: shared.ts };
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
  yield* fake.addConversation({
    id: SHARED_JOINED,
    kind: "public_channel",
    name: "acme-partner",
    members: [DEFAULT_WORKSPACE.alice, DEFAULT_WORKSPACE.bob],
    externalHost: PARTNER_TEAM,
  });
  yield* fake.addConversation({
    id: SHARED_UNJOINED,
    kind: "public_channel",
    name: "acme-outside",
    members: [DEFAULT_WORKSPACE.bob],
    externalHost: PARTNER_TEAM,
  });
  yield* fake.post({
    channel: SHARED_UNJOINED,
    user: DEFAULT_WORKSPACE.bob,
    text: "Partner kickoff notes",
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
