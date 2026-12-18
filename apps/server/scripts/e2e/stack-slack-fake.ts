import {
  CHAOS_PROFILES,
  isChaosProfile,
} from "@avazal/fakes/slack/chaos/profiles";
import {
  type FakeCanvasCommentInput,
  type FakeCanvasInput,
  type FakeCdnFaults,
  type FakeChaos,
  type FakeConversationInput,
  type FakeListInput,
  type FakePostInput,
  type FakeReactionInput,
  type FakeShareInput,
  type FakeTab,
  type FakeWorkspaceInput,
  makeSlackFake,
  SlackFake,
  type SlackFakeShape,
} from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { BunRuntime } from "@effect/platform-bun";
import { Config, Console, Duration, Effect, Layer, Option } from "effect";
import {
  type ControlRoutes,
  type RouteInput,
  routeTable,
  serveControl,
} from "./control-server";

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
  readonly threadTs?: string;
  readonly thumb?: {
    readonly height: number;
    readonly kind: "image" | "video";
    readonly path: string;
    readonly width: number;
  };
  readonly tiny?: string;
  readonly ts?: string;
  readonly user: string;
  readonly width: number;
}

const leafText = (value: unknown): string => {
  if (Array.isArray(value)) {
    return value.map(leafText).join("");
  }
  if (typeof value !== "object" || value === null) {
    return "";
  }
  return Object.entries(value)
    .map(([key, entry]) =>
      key === "text" && typeof entry === "string" ? entry : leafText(entry)
    )
    .join("");
};

type ControlInput = RouteInput<SlackFake> & { readonly fake: SlackFakeShape };

const ROUTES: ControlRoutes<SlackFake, { readonly fake: SlackFakeShape }> = {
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
  "GET /history": async ({ fake, run, url }) =>
    (
      (await run(fake.conversation(url.searchParams.get("channel") ?? "")))
        ?.messages ?? []
    ).map((message) => ({
      ts: message.ts,
      user: message.user,
      text: message.text || leafText(message.blocks),
      files: (message.files ?? []).length,
      reactions: (message.reactions ?? []).map((reaction) => reaction.name),
    })),
  "GET /app-mentions": ({ fake, run }) => run(fake.appMentions()),
  "GET /list-item": async ({ fake, run, url }) => {
    const item = await run(
      fake.surfaces.listItem(
        url.searchParams.get("list") ?? "",
        url.searchParams.get("item") ?? ""
      )
    );
    return item === undefined ? null : Object.fromEntries(item.fields);
  },
  "GET /canvas-comments": async ({ fake, run, url }) =>
    (
      await run(
        fake.surfaces.canvasComments(url.searchParams.get("canvas") ?? "")
      )
    ).map((thread) => ({
      block: thread.text,
      replies: thread.replies.map((reply) => ({
        user: reply.user,
        text: reply.text,
      })),
    })),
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
  "POST /refuse-consent": async ({ fake, run, url }) => {
    await run(fake.refuseConsent(url.searchParams.get("error") ?? undefined));
    return "ok";
  },
  "POST /consent-as": async ({ fake, request, run }) => {
    const { user } = (await request.json()) as { readonly user: string };
    await run(fake.consentAs(user));
    return "ok";
  },
  "POST /dnd-schedule": async ({ fake, request, run }) => {
    const { user, start, end } = (await request.json()) as {
      readonly user: string;
      readonly start: number;
      readonly end: number;
    };
    const presence = await run(fake.presence(user));
    presence.schedule = { start, end };
    return "ok";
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
  "GET /chaos": ({ fake, run }) => run(fake.chaos()),
  "POST /chaos": async ({ fake, request, run }) => {
    const { profile, ...overrides } = (await request.json()) as FakeChaos & {
      readonly profile?: string;
    };
    if (profile !== undefined && !isChaosProfile(profile)) {
      return { error: `unknown chaos profile ${profile}` };
    }
    const chaos = {
      ...(profile === undefined ? {} : CHAOS_PROFILES[profile]),
      ...overrides,
    };
    await run(fake.setChaos(chaos));
    return chaos;
  },
  "POST /generate": async ({ fake, request, run }) =>
    run(fake.generateWorkspace((await request.json()) as FakeWorkspaceInput)),
  "POST /revoke": async ({ fake, request, run }) => {
    const { user } = (await request.json()) as { readonly user: string };
    await run(fake.revoke(user));
    return "ok";
  },
  "POST /disconnect-socket": async ({ fake, run }) => {
    await run(fake.disconnectSocket());
    return "ok";
  },
  "POST /fail-next-update": async ({ fake, run }) => {
    await run(fake.refuseNext("slackLists.items.update", "missing_scope"));
    return "ok";
  },
  "POST /rate-limit": async ({ fake, request, run }) => {
    const { method, seconds, calls } = (await request.json()) as {
      readonly calls: number;
      readonly method: string;
      readonly seconds: number;
    };
    await run(fake.rateLimit(method, Duration.seconds(seconds), { calls }));
    return "ok";
  },
  "POST /cdn-faults": async ({ fake, request, run }) => {
    const faults = (await request.json()) as FakeCdnFaults;
    await run(fake.setCdnFaults(faults));
    return faults;
  },
  "POST /pace": async ({ fake, request, run }) => {
    const { method, intervalMs } = (await request.json()) as {
      readonly intervalMs: number | null;
      readonly method: string;
    };
    await run(
      fake.pace(
        method,
        intervalMs === null ? null : Duration.millis(intervalMs)
      )
    );
    return "ok";
  },
  "POST /expire-file": async ({ fake, request, run }) => {
    const { fileId } = (await request.json()) as { readonly fileId: string };
    await run(fake.expireFileUrls(fileId));
    return "ok";
  },
  "POST /media": async ({ fake, request, run }) => {
    const input = (await request.json()) as MediaRequest;
    const bytes = await Bun.file(input.path).arrayBuffer();
    const thumb = input.thumb;
    const backdated = input.ts !== undefined;
    await run(fake.setAutoEvents(!backdated));
    const shared = await run(
      fake.shareMedia(fake.baseUrl, {
        bytes,
        ...(input.threadTs === undefined ? {} : { threadTs: input.threadTs }),
        ...(input.ts === undefined ? {} : { ts: input.ts }),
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
                ...(input.tiny === undefined ? {} : { tiny: input.tiny }),
                thumb: {
                  ...thumb,
                  bytes: await Bun.file(thumb.path).arrayBuffer(),
                  mimeType: "image/jpeg",
                },
              },
            }),
      })
    );
    await run(fake.setAutoEvents(true));
    return { channel: shared.channel, fileId: shared.fileId, ts: shared.ts };
  },
  "POST /user": async ({ fake, request, run }) => {
    const input = (await request.json()) as Parameters<typeof fake.addUser>[0];
    return run(fake.addUser(input));
  },
  "POST /conversation": async ({ fake, request, run }) => {
    const input = (await request.json()) as FakeConversationInput;
    return { id: await run(fake.addConversation(input)) };
  },
  "POST /canvas": async ({ fake, request, run }) => {
    const input = (await request.json()) as FakeCanvasInput;
    return { id: await run(fake.surfaces.addCanvas(input)) };
  },
  "POST /canvas-comment": async ({ fake, request, run }) => {
    const { canvasId, ...input } = (await request.json()) as {
      readonly canvasId: string;
    } & FakeCanvasCommentInput;
    return { ts: await run(fake.surfaces.addCanvasComment(canvasId, input)) };
  },
  "POST /share": async ({ fake, request, run }) => {
    const input = (await request.json()) as FakeShareInput;
    const shared = await run(fake.shareFile(fake.baseUrl, input));
    return { channel: shared.channel, ts: shared.ts };
  },
  "POST /tab": async ({ fake, request, run }) => {
    const input = (await request.json()) as FakeTab & {
      readonly channel: string;
    };
    const { channel, ...tab } = input;
    await run(fake.surfaces.addTab(channel, tab));
    return "ok";
  },
  "POST /channels": async ({ fake, request, run }) => {
    const { count } = (await request.json()) as { readonly count: number };
    return run(
      Effect.forEach(
        Array.from({ length: count }, (_, index) => index + 1),
        (index) =>
          fake.addConversation({
            id: `C0BULK${index}`,
            kind: "public_channel",
            name: `team-${index}`,
            members: [DEFAULT_WORKSPACE.alice, DEFAULT_WORKSPACE.bob],
          })
      )
    );
  },
  "POST /list": async ({ fake, request, run }) => {
    const input = (await request.json()) as FakeListInput;
    return run(fake.surfaces.addList(input));
  },
  "POST /post": async ({ fake, request, run }) => {
    const input = (await request.json()) as FakePostInput;
    const backdated = input.ts !== undefined;
    const posted = await run(
      Effect.gen(function* () {
        yield* fake.setAutoEvents(!backdated);
        const sent = yield* fake.post(input);
        yield* fake.setAutoEvents(true);
        return sent;
      })
    );
    return { channel: posted.channel, ts: posted.ts };
  },
  "POST /mark": async ({ fake, request, run }) => {
    const input = (await request.json()) as MembershipInput & {
      readonly ts: string;
    };
    return await run(fake.markRead(input.channel, input.user, input.ts));
  },
  "POST /react": async ({ fake, request, run }) => {
    const input = (await request.json()) as FakeReactionInput;
    await run(fake.react(input));
    return "ok";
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
  yield* seed;
  const events = yield* Config.option(
    Config.all([
      Config.string("SLACK_EVENTS_URL"),
      Config.string("SLACK_SIGNING_SECRET"),
    ])
  );
  if (Option.isSome(events)) {
    yield* fake.deliverTo(...events.value);
  }
  yield* serveControl(CONTROL_PORT, routeTable(ROUTES, { fake }));
  yield* Console.log(`fake slack ${fake.baseUrl} control=${CONTROL_PORT}`);
  return yield* Effect.never;
});

BunRuntime.runMain(
  program.pipe(
    Effect.provide(
      Layer.scoped(SlackFake, makeSlackFake({ port: FAKE_PORT })).pipe(
        Layer.orDie
      )
    ),
    Effect.scoped
  )
);
