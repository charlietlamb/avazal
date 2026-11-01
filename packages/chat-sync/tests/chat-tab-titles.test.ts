import { expect } from "bun:test";
import { CAPABILITIES } from "@avazal/chat/capabilities";
import type { ChatSession } from "@avazal/chat/chat-provider";
import { Rejected } from "@avazal/chat/errors";
import type { ChatCapabilities } from "@avazal/schema/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Layer, Ref, TestClock } from "effect";
import {
  ChatTabTitles,
  ChatTabTitlesLive,
} from "../src/services/chat-tab-titles";
import {
  type ConversationWriter,
  WriteContext,
  WriteNotFound,
} from "../src/services/write-context";

const WORKSPACE = ChatWorkspaceId.make("chws_titles");
const CHANNEL = ConversationId.make("chcv_titles");
const OTHER = ConversationId.make("chcv_missing");
const SESSION = { organizationId: "org_titles", userId: "user_titles" };
const TODO = ExternalId.make("F0TODO");
const PLAN = ExternalId.make("F0PLAN");
const BROKEN = ExternalId.make("F0BROKEN");

const TITLES: Readonly<Record<string, string | null>> = {
  [TODO]: "Todo",
  [PLAN]: "Planning",
};

interface Fake {
  readonly capabilities: ChatCapabilities;
  readonly lookups: Ref.Ref<readonly string[]>;
}

const session = (lookups: Ref.Ref<readonly string[]>) =>
  ({
    fileTitle: (fileId: ExternalId) =>
      Effect.zipRight(
        Ref.update(lookups, (all) => [...all, fileId]),
        fileId === BROKEN
          ? Effect.fail(new Rejected({ reason: "files.info failed" }))
          : Effect.succeed(TITLES[fileId] ?? null)
      ),
  }) as unknown as ChatSession;

const writerFor = ({ capabilities, lookups }: Fake) =>
  ({
    capabilities,
    workspaceId: WORKSPACE,
    viewer: { accountId: "chac_viewer" },
    run: <A>(use: (chat: ChatSession) => Effect.Effect<A, unknown>) =>
      use(session(lookups)).pipe(
        Effect.mapError(() => new Rejected({ reason: "Slack said no" }))
      ),
  }) as unknown as ConversationWriter;

const live = (fake: Fake) =>
  ChatTabTitlesLive.pipe(
    Layer.provide(
      Layer.succeed(
        WriteContext,
        WriteContext.of({
          forViewer: () => Effect.dieMessage("not used"),
          inWorkspace: () => Effect.dieMessage("not used"),
          inConversation: (_, conversationId) =>
            conversationId === CHANNEL
              ? Effect.succeed(writerFor(fake))
              : Effect.fail(new WriteNotFound()),
        })
      )
    )
  );

const withTitles = <A, E>(
  capabilities: ChatCapabilities,
  body: (
    titles: ChatTabTitles["Type"],
    lookups: Ref.Ref<readonly string[]>
  ) => Effect.Effect<A, E>
) =>
  Effect.gen(function* () {
    const lookups = yield* Ref.make<readonly string[]>([]);
    return yield* Effect.flatMap(ChatTabTitles, (titles) =>
      body(titles, lookups)
    ).pipe(Effect.provide(live({ capabilities, lookups })));
  });

it.effect("resolves each file title once and serves repeats from cache", () =>
  withTitles(CAPABILITIES.slack, (titles, lookups) =>
    Effect.gen(function* () {
      expect(
        yield* titles.titles(SESSION, CHANNEL, [TODO, PLAN, TODO])
      ).toEqual({ [TODO]: "Todo", [PLAN]: "Planning" });
      expect(yield* titles.titles(SESSION, CHANNEL, [PLAN, TODO])).toEqual({
        [PLAN]: "Planning",
        [TODO]: "Todo",
      });
      expect([...(yield* Ref.get(lookups))].sort()).toEqual([PLAN, TODO]);
    })
  )
);

it.effect("refetches a title after the cache expires", () =>
  withTitles(CAPABILITIES.slack, (titles, lookups) =>
    Effect.gen(function* () {
      yield* titles.titles(SESSION, CHANNEL, [TODO]);
      yield* TestClock.adjust(Duration.minutes(30));
      yield* titles.titles(SESSION, CHANNEL, [TODO]);
      expect(yield* Ref.get(lookups)).toEqual([TODO]);
      yield* TestClock.adjust(Duration.minutes(31));
      yield* titles.titles(SESSION, CHANNEL, [TODO]);
      expect(yield* Ref.get(lookups)).toEqual([TODO, TODO]);
    })
  )
);

it.effect("a failed lookup is unknown and is not cached", () =>
  withTitles(CAPABILITIES.slack, (titles, lookups) =>
    Effect.gen(function* () {
      expect(yield* titles.titles(SESSION, CHANNEL, [BROKEN, TODO])).toEqual({
        [BROKEN]: null,
        [TODO]: "Todo",
      });
      yield* titles.titles(SESSION, CHANNEL, [BROKEN]);
      expect(
        (yield* Ref.get(lookups)).filter((fileId) => fileId === BROKEN)
      ).toEqual([BROKEN, BROKEN]);
    })
  )
);

it.effect("providers without canvases or lists return no titles", () =>
  withTitles(CAPABILITIES.teams, (titles, lookups) =>
    Effect.gen(function* () {
      expect(yield* titles.titles(SESSION, CHANNEL, [TODO])).toEqual({});
      expect(yield* Ref.get(lookups)).toEqual([]);
    })
  )
);

it.effect("a conversation the viewer cannot see is not found", () =>
  withTitles(CAPABILITIES.slack, (titles) =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(titles.titles(SESSION, OTHER, [TODO]));
      expect(error._tag).toBe("WriteNotFound");
    })
  )
);
