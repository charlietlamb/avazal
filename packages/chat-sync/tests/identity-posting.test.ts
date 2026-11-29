import { describe, expect, test } from "bun:test";
import { Connections } from "@avazal/auth/connections/connections";
import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import {
  type BotInspection,
  type ChatProviderShape,
  ChatProviders,
  type ChatSession,
} from "@avazal/chat/ports/chat-provider";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import type { Viewer } from "@avazal/chat/repositories/db/viewer";
import {
  type ActingIdentity,
  AgentIdentityId,
} from "@avazal/schema/agents/identity";
import type { PostingPlan } from "@avazal/schema/agents/identity-posting";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Either, Layer, Option, Redacted, Ref } from "effect";
import { ChatTokens } from "../src/services/connections/chat-tokens";
import { makeIdentityPosting } from "../src/services/writes/identity-posting";

const viewer = {
  memberId: ExternalId.make("U0ALICE"),
  accountId: "chac_alice",
} as unknown as Viewer;

const identity = (overrides: Partial<ActingIdentity> = {}): ActingIdentity => ({
  persona: {
    identityId: AgentIdentityId.make("agid_claude"),
    name: "Claude",
    handle: "claude",
    avatarUrl: "https://cdn.test/c.png",
    instructions: "",
  },
  reach: { _tag: "Owner" },
  audience: "owner",
  posting: { _tag: "SharedBot" },
  postAsOwnerFallback: false,
  ...overrides,
});

interface Posted {
  readonly plan: PostingPlan["_tag"];
  readonly token: string;
}

const scenario = (
  granted: readonly string[] | null,
  slackHas: readonly string[],
  rejects: (plan: PostingPlan) => string | undefined
) =>
  Effect.gen(function* () {
    const scopes = yield* Ref.make(granted);
    const refreshed = yield* Ref.make(0);
    const grants = ChatBotGrants.of({
      find: () =>
        Effect.map(Ref.get(scopes), (held) =>
          held === null
            ? Option.none()
            : Option.some({
                authAccountId: "bot-auth",
                installerMemberId: "U0ALICE",
                providerAccountId: "T0:U0BOT",
                providerId: "slack-connect",
                botUserId: "U0BOT",
                scopes: held,
                userId: "user_alice",
              })
        ),
      credentialOf: () =>
        Effect.succeed(
          Option.some({
            userId: "user_alice",
            providerId: "slack-connect",
            providerAccountId: "T0:U0BOT",
          })
        ),
      refresh: (_: string, inspection: BotInspection) =>
        Ref.set(scopes, inspection.scopes).pipe(
          Effect.zipRight(Ref.update(refreshed, (count) => count + 1))
        ),
    } as never);
    const provider = {
      inspectBot: () =>
        Effect.succeed({
          botUserId: ExternalId.make("U0BOT"),
          scopes: slackHas,
        }),
      session: (token: Redacted.Redacted, _?: unknown, plan?: PostingPlan) =>
        ({ token: Redacted.value(token), plan }) as unknown as ChatSession,
    } as unknown as ChatProviderShape;
    const layers = Layer.mergeAll(
      Layer.succeed(ChatBotGrants, grants),
      Layer.succeed(ChatTokens, {
        accessToken: () => Effect.succeed(Redacted.make("xoxp-owner")),
      } as never),
      Layer.succeed(Connections, {
        accessToken: () => Effect.succeed(Redacted.make("xoxb-bot")),
      } as never),
      Layer.succeed(ChatProviders, {
        forProvider: () => Effect.succeed(provider),
      } as never)
    );
    const posting = yield* Effect.provide(makeIdentityPosting, layers);
    const attempts: PostingPlan["_tag"][] = [];
    const use = (
      session: ChatSession
    ): Effect.Effect<Posted, ChatWriteError> => {
      const { token, plan } = session as unknown as {
        token: string;
        plan: PostingPlan;
      };
      attempts.push(plan._tag);
      const code = rejects(plan);
      return code === undefined
        ? Effect.succeed({ plan: plan._tag, token })
        : Effect.fail(new Rejected({ reason: code, code }));
    };
    return {
      post: (acting: ActingIdentity) =>
        Effect.either(posting.run(provider, viewer, acting, use)),
      attempts,
      refreshed: Ref.get(refreshed),
    };
  });

const FULL = ["chat:write", "chat:write.customize"];

const run = <A>(effect: Effect.Effect<A>) => Effect.runPromise(effect);

describe("IdentityPosting", () => {
  test("a persona post uses the bot token with the persona", () =>
    run(
      Effect.gen(function* () {
        const world = yield* scenario(FULL, FULL, () => undefined);
        expect(yield* world.post(identity())).toEqual(
          Either.right({ plan: "Persona", token: "xoxb-bot" })
        );
      })
    ));

  test("a revoked customize scope refreshes the grant and steps down to plain", () =>
    run(
      Effect.gen(function* () {
        const world = yield* scenario(FULL, ["chat:write"], (plan) =>
          plan._tag === "Persona" ? "missing_scope" : undefined
        );
        expect(yield* world.post(identity())).toEqual(
          Either.right({ plan: "Plain", token: "xoxb-bot" })
        );
        expect(world.attempts).toEqual(["Persona", "Plain"]);
        expect(yield* world.refreshed).toBe(1);
      })
    ));

  test("a bot that cannot post refuses with reinstall and never posts as the owner", () =>
    run(
      Effect.gen(function* () {
        const world = yield* scenario(FULL, [], () => "invalid_auth");
        const result = yield* world.post(identity());
        expect(Either.isLeft(result)).toBe(true);
        expect(Either.getLeft(result)).toEqual(
          Option.some(
            expect.objectContaining({ recovery: "reconnectSlackConnect" })
          )
        );
        expect(world.attempts).toEqual(["Persona"]);
      })
    ));

  test("an owner who opted in gets the post as themselves after the bot fails", () =>
    run(
      Effect.gen(function* () {
        const world = yield* scenario(FULL, [], (plan) =>
          plan._tag === "AsOwner" ? undefined : "invalid_auth"
        );
        expect(
          yield* world.post(identity({ postAsOwnerFallback: true }))
        ).toEqual(Either.right({ plan: "AsOwner", token: "xoxp-owner" }));
        expect(world.attempts).toEqual(["Persona", "AsOwner"]);
      })
    ));

  test("no bot install refuses with install", () =>
    run(
      Effect.gen(function* () {
        const world = yield* scenario(null, [], () => undefined);
        expect(Either.getLeft(yield* world.post(identity()))).toEqual(
          Option.some(
            expect.objectContaining({ recovery: "installSlackConnect" })
          )
        );
        expect(world.attempts).toEqual([]);
      })
    ));

  test("any other Slack error fails without stepping down", () =>
    run(
      Effect.gen(function* () {
        const world = yield* scenario(FULL, FULL, () => "channel_not_found");
        expect(Either.isLeft(yield* world.post(identity()))).toBe(true);
        expect(world.attempts).toEqual(["Persona"]);
        expect(yield* world.refreshed).toBe(0);
      })
    ));
});
