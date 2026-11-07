import { expect } from "bun:test";
import { CAPABILITIES } from "@avazal/chat/domain/capabilities";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ChatSurfaceReads } from "@avazal/chat/repositories/surfaces/surfaces";
import type { ChatCapabilities } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Layer, Option, Ref, TestClock } from "effect";
import {
  ChatTabTitles,
  ChatTabTitlesLive,
} from "../src/services/surfaces/chat-tab-titles";
import {
  type ConversationWriter,
  WriteContext,
  WriteNotFound,
} from "../src/services/writes/write-context";

const WORKSPACE = ChatWorkspaceId.make("chws_titles");
const CHANNEL = ConversationId.make("chcv_titles");
const OTHER = ConversationId.make("chcv_missing");
const SESSION = { organizationId: "org_titles", userId: "user_titles" };
const TODO = ExternalId.make("F0TODO");
const PLAN = ExternalId.make("F0PLAN");
const BROKEN = ExternalId.make("F0BROKEN");
const UNTITLED = ExternalId.make("F0UNTITLED");
const ELSEWHERE = ExternalId.make("F0ELSEWHERE");

const REMOTE: Readonly<Record<string, string>> = {
  [TODO]: "Todo",
  [PLAN]: "Planning",
  [UNTITLED]: UNTITLED,
  [ELSEWHERE]: "Private notes",
};

interface Fake {
  readonly capabilities: ChatCapabilities;
  readonly lookups: Ref.Ref<readonly string[]>;
  readonly saved: Ref.Ref<Map<string, string>>;
}

const upserted = (fileId: ExternalId, name: string): ChatChange =>
  ({
    _tag: "FileUpserted",
    file: {
      id: fileId,
      name,
      title: null,
      mimeType: null,
      fileType: "quip",
      mode: "canvas",
      size: null,
      imageSize: null,
      access: "ok",
      deletedAt: null,
    },
    source: { url: null, thumbUrl: null },
  }) as ChatChange;

const session = (lookups: Ref.Ref<readonly string[]>) =>
  ({
    fileInfo: (fileId: ExternalId) =>
      Effect.zipRight(
        Ref.update(lookups, (all) => [...all, fileId]),
        fileId === BROKEN
          ? Effect.fail(new Rejected({ reason: "files.info failed" }))
          : Effect.succeed({
              changes: [upserted(fileId, REMOTE[fileId] ?? fileId)],
              next: Option.none(),
            })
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

const TABS = [TODO, PLAN, BROKEN, UNTITLED].map((fileId) => ({
  kind: "canvas",
  label: "",
  fileId,
}));

const live = (fake: Fake) =>
  ChatTabTitlesLive.pipe(
    Layer.provide(
      Layer.mergeAll(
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
        ),
        Layer.succeed(ChatReads, {
          conversation: () =>
            Effect.succeed(Option.some({ conversation: { tabs: TABS } })),
        } as unknown as ChatReads["Type"]),
        Layer.succeed(ChatSurfaceReads, {
          fileTitles: (_: unknown, fileIds: readonly ExternalId[]) =>
            Effect.map(
              Ref.get(fake.saved),
              (saved) =>
                new Map(
                  fileIds.flatMap((fileId) => {
                    const title = saved.get(fileId);
                    return title === undefined || title === fileId
                      ? []
                      : [[fileId, title] as const];
                  })
                )
            ),
        } as unknown as ChatSurfaceReads["Type"]),
        Layer.succeed(ChatStore, {
          apply: (_: unknown, changes: readonly ChatChange[]) =>
            Effect.as(
              Ref.update(fake.saved, (saved) => {
                const next = new Map(saved);
                for (const change of changes) {
                  if (change._tag === "FileUpserted") {
                    next.set(change.file.id, change.file.name);
                  }
                }
                return next;
              }),
              Option.some(changes.length)
            ),
        } as unknown as ChatStore["Type"])
      )
    )
  );

const withTitles = <A, E>(
  capabilities: ChatCapabilities,
  body: (titles: ChatTabTitles["Type"], fake: Fake) => Effect.Effect<A, E>,
  saved: Readonly<Record<string, string>> = {}
) =>
  Effect.gen(function* () {
    const fake: Fake = {
      capabilities,
      lookups: yield* Ref.make<readonly string[]>([]),
      saved: yield* Ref.make(new Map(Object.entries(saved))),
    };
    return yield* Effect.flatMap(ChatTabTitles, (titles) =>
      body(titles, fake)
    ).pipe(Effect.provide(live(fake)));
  });

it.effect("resolves each title once, saves it and serves repeats", () =>
  withTitles(CAPABILITIES.slack, (titles, { lookups, saved }) =>
    Effect.gen(function* () {
      expect(
        yield* titles.titles(SESSION, CHANNEL, [TODO, PLAN, TODO])
      ).toEqual({ [TODO]: "Todo", [PLAN]: "Planning" });
      expect(yield* titles.titles(SESSION, CHANNEL, [PLAN, TODO])).toEqual({
        [PLAN]: "Planning",
        [TODO]: "Todo",
      });
      expect([...(yield* Ref.get(lookups))].sort()).toEqual([PLAN, TODO]);
      expect(Object.fromEntries(yield* Ref.get(saved))).toEqual({
        [TODO]: "Todo",
        [PLAN]: "Planning",
      });
    })
  )
);

it.effect("saved titles survive a restart and a failing Slack", () =>
  withTitles(
    CAPABILITIES.slack,
    (titles, { lookups }) =>
      Effect.gen(function* () {
        expect(yield* titles.titles(SESSION, CHANNEL, [BROKEN, TODO])).toEqual({
          [BROKEN]: "Roadmap",
          [TODO]: "Todo",
        });
        yield* Effect.yieldNow();
        expect([...(yield* Ref.get(lookups))].sort()).toEqual([BROKEN, TODO]);
      }),
    { [BROKEN]: "Roadmap", [TODO]: "Todo" }
  )
);

it.effect("a rename in Slack replaces the saved title after a refresh", () =>
  withTitles(
    CAPABILITIES.slack,
    (titles, { saved }) =>
      Effect.gen(function* () {
        expect(yield* titles.titles(SESSION, CHANNEL, [PLAN])).toEqual({
          [PLAN]: "Old plan",
        });
        yield* Effect.yieldNow();
        expect((yield* Ref.get(saved)).get(PLAN)).toBe("Planning");
        expect(yield* titles.titles(SESSION, CHANNEL, [PLAN])).toEqual({
          [PLAN]: "Planning",
        });
      }),
    { [PLAN]: "Old plan" }
  )
);

it.effect("refreshes from Slack again after the cache expires", () =>
  withTitles(CAPABILITIES.slack, (titles, { lookups }) =>
    Effect.gen(function* () {
      yield* titles.titles(SESSION, CHANNEL, [TODO]);
      yield* TestClock.adjust(Duration.minutes(30));
      yield* titles.titles(SESSION, CHANNEL, [TODO]);
      expect(yield* Ref.get(lookups)).toEqual([TODO]);
      yield* TestClock.adjust(Duration.minutes(31));
      yield* titles.titles(SESSION, CHANNEL, [TODO]);
      yield* Effect.yieldNow();
      expect(yield* Ref.get(lookups)).toEqual([TODO, TODO]);
    })
  )
);

it.effect("an unknown failed lookup is null and is retried", () =>
  withTitles(CAPABILITIES.slack, (titles, { lookups }) =>
    Effect.gen(function* () {
      expect(
        yield* titles.titles(SESSION, CHANNEL, [BROKEN, UNTITLED])
      ).toEqual({ [BROKEN]: null, [UNTITLED]: null });
      yield* titles.titles(SESSION, CHANNEL, [BROKEN]);
      expect(
        (yield* Ref.get(lookups)).filter((fileId) => fileId === BROKEN)
      ).toEqual([BROKEN, BROKEN]);
    })
  )
);

it.effect("saved titles are only read for the conversation's own tabs", () =>
  withTitles(
    CAPABILITIES.slack,
    (titles, { lookups }) =>
      Effect.gen(function* () {
        expect(yield* titles.titles(SESSION, CHANNEL, [ELSEWHERE])).toEqual({
          [ELSEWHERE]: "Private notes",
        });
        expect(yield* Ref.get(lookups)).toEqual([ELSEWHERE]);
      }),
    { [ELSEWHERE]: "Stale private notes" }
  )
);

it.effect("providers without canvases or lists return no titles", () =>
  withTitles(CAPABILITIES.teams, (titles, { lookups }) =>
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
