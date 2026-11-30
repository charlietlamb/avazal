import { expect } from "bun:test";
import type { UnfurlLinks } from "@avazal/ambient/domain/jobs";
import type { TaskRow } from "@avazal/chat/domain/tasks/task-changes";
import { replaceTaskRows } from "@avazal/chat/repositories/tasks/task-rows";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatConversationMember,
  chatEmoji,
  chatMember,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { LinkUnfurls } from "../../src/assistant/link-unfurls";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { connectSlack, SLACK } from "../chat/chat-write-harness";
import { linkSlackConnect, queuedJobs } from "./assistant-harness";

const SCHEMA = [
  { id: "Col0", name: "Item", type: "text", is_primary_column: true },
  { id: "Col1", name: "Done", type: "todo_completed" },
  { id: "Col2", name: "Assignee", type: "todo_assignee" },
] as const;

const row = (
  itemId: string,
  title: string,
  { done = false, assignee = [] as readonly string[] } = {}
): TaskRow => ({
  itemId,
  title,
  assigneeIds: assignee,
  creatorId: null,
  status: null,
  done,
  commentCount: 0,
  updatedAt: new Date(0),
});

const workspaceWithLists = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const poster = `U0${slug.toUpperCase()}`;
    const team = `C0${slug.toUpperCase()}TEAM`;
    const launch = `C0${slug.toUpperCase()}PRIV`;
    const open = yield* fake.surfaces.addList({
      title: "Launch todo",
      user: SLACK.bob,
      schema: [...SCHEMA],
      items: [{ fields: {} }, { fields: {} }, { fields: {} }],
    });
    const secret = yield* fake.surfaces.addList({
      title: "Layoff plan",
      user: SLACK.bob,
      schema: [...SCHEMA],
      items: [],
    });
    yield* fake.addConversation({
      id: team,
      kind: "public_channel",
      name: `${slug}-team`,
      members: [poster, SLACK.bob],
      tabs: [{ type: "list", fileId: open.id, label: "Todo" }],
    });
    yield* fake.addConversation({
      id: launch,
      kind: "private_channel",
      name: `${slug}-launch`,
      members: [poster, SLACK.bob],
      tabs: [{ type: "list", fileId: secret.id, label: "Plan" }],
    });
    yield* fake.shareFile(fake.baseUrl, {
      channel: team,
      fileId: open.id,
      user: SLACK.bob,
    });
    yield* fake.shareFile(fake.baseUrl, {
      channel: launch,
      fileId: secret.id,
      user: SLACK.bob,
    });
    const connection = yield* connectSlack(slug);
    yield* linkSlackConnect(connection.session);
    const scope = {
      organizationId: connection.organizationId,
      workspaceId: connection.workspaceId,
    };
    const [fixSync = "", shipIt = "", docs = ""] = open.itemIds;
    yield* replaceTaskRows(
      db,
      sealed,
      scope,
      open.id,
      () =>
        Option.some({
          change: {
            before: [],
            after: [
              row(fixSync, "Fix sync retry", { assignee: [SLACK.bob] }),
              row(shipIt, ":partyparrot: Ship it"),
              row(docs, "Write docs", { done: true }),
            ],
          },
          events: [],
        }),
      new Date()
    );
    yield* replaceTaskRows(
      db,
      sealed,
      scope,
      secret.id,
      () => Option.some({ change: { before: [], after: [] }, events: [] }),
      new Date()
    );
    yield* Effect.flatMap(
      fake.join({ channel: launch, user: poster }),
      receive
    );
    return {
      ...connection,
      db,
      poster,
      team,
      launch,
      list: `https://avazal.com/o/lst_${open.id}`,
      item: `https://avazal.com/o/tsk_${open.id}.${fixSync}`,
      shipIt: `https://avazal.com/o/tsk_${open.id}.${shipIt}`,
      secret: `https://avazal.com/o/lst_${secret.id}`,
      unknown: "https://avazal.com/o/lst_F0NOSUCHLIST",
    };
  });

type Setup = Effect.Effect.Success<ReturnType<typeof workspaceWithLists>>;

interface Card {
  readonly blocks: readonly object[];
  readonly text: string;
}

const receive = (envelope: object) =>
  Effect.flatMap(ChatIngest, (ingest) =>
    ingest.receive(
      SLACK_PROVIDER_ID,
      { headers: {}, rawBody: JSON.stringify(envelope) },
      { trusted: true }
    )
  );

const paste = (
  setup: Setup,
  unfurlId: string,
  links: readonly string[],
  options: { readonly user?: string } = {}
) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const { user = setup.poster } = options;
    const { envelope } = yield* fake.pushEvent({
      type: "link_shared",
      ...(user === "" ? {} : { user }),
      channel: SLACK.general,
      message_ts: "1700000000.000100",
      unfurl_id: unfurlId,
      source: "conversations_history",
      links: links.map((url) => ({ domain: "avazal.com", url })),
    });
    yield* receive(envelope);
    const jobs = (yield* queuedJobs).filter(
      (job): job is UnfurlLinks =>
        job._tag === "UnfurlLinks" &&
        job.workspaceId === setup.workspaceId &&
        job.shared.unfurlId === unfurlId
    );
    expect(jobs).toHaveLength(1);
    const [job] = jobs;
    if (job === undefined) {
      return yield* Effect.dieMessage("no unfurl job was enqueued");
    }
    yield* Effect.flatMap(LinkUnfurls, (unfurls) => unfurls.unfurl(job));
    const calls = (yield* fake.views.unfurls()).filter(
      (call) => call.unfurlId === unfurlId
    );
    expect(calls).toHaveLength(1);
    const cards = Object.fromEntries(
      Object.entries(calls[0]?.unfurls ?? {}).map(([url, card]) => {
        const { blocks } = card as { readonly blocks: readonly object[] };
        return [url, { blocks, text: JSON.stringify(blocks) }];
      })
    );
    return cards as Readonly<Record<string, Card>>;
  });

const card = (cards: Readonly<Record<string, Card>>, url: string) => {
  const found = cards[url];
  if (found === undefined) {
    throw new Error(`no card for ${url}`);
  }
  return found;
};

const emojiRows = (setup: Setup, name: string) =>
  Effect.promise(() =>
    setup.db
      .select()
      .from(chatEmoji)
      .where(
        and(
          eq(chatEmoji.workspaceId, setup.workspaceId),
          eq(chatEmoji.name, name)
        )
      )
  );

const NO_IMAGE = ['"type":"image"', "image_url", "emoji.slack-edge.com"];

it.live(ChatApiHarness, 180_000)("link unfurls", (it) => {
  it.effect(
    "a list link in an internal channel unfurls as a full list card, and an unknown id as the generic card, in one call",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspaceWithLists("uf01");
        const cards = yield* paste(setup, "Uf0UFURL1", [
          setup.list,
          setup.unknown,
        ]);

        expect(Object.keys(cards).sort()).toEqual(
          [setup.list, setup.unknown].sort()
        );
        const full = card(cards, setup.list);
        expect(full.text).toContain("Launch todo");
        expect(full.text).toContain("#uf01-team");
        expect(full.text).toContain("2 open · 1 done");
        expect(full.text).toContain("Fix sync retry");
        expect(full.text).toContain(":partyparrot: Ship it");
        expect(full.text).not.toContain("Write docs");
        expect(full.text).toContain(setup.list);
        expect(full.text).not.toContain('"color"');
        const generic = card(cards, setup.unknown);
        expect(generic.text).toContain("Shared from Avazal");
        expect(generic.text).not.toContain("Launch todo");
      }).pipe(Effect.scoped)
  );

  it.effect("an item link unfurls as a full item card", () =>
    Effect.gen(function* () {
      const setup = yield* workspaceWithLists("uf02");
      const cards = yield* paste(setup, "Uf0UFURL2", [setup.item]);

      const item = card(cards, setup.item);
      expect(item.text).toContain("Fix sync retry");
      expect(item.text).toContain("Launch todo");
      expect(item.text).toContain("Open");
      expect(item.text).toContain("*Owner*");
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a private channel's list pasted in a public channel by one of its members says only who shared it and where, never the title",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspaceWithLists("uf03");
        const cards = yield* paste(setup, "Uf0UFURL3", [setup.secret]);

        const hidden = card(cards, setup.secret);
        expect(hidden.text).toContain(
          "shared a todo list from a private channel at"
        );
        expect(hidden.text).not.toContain("Layoff plan");
        expect(hidden.text).not.toContain("uf03-launch");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a poster who isn't in the private source, or a link with no poster, gets the generic card with no content",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspaceWithLists("uf04");
        const stranger = yield* paste(setup, "Uf0UFURL4", [setup.secret], {
          user: "U0NOTINCHANNEL",
        });
        const anonymous = yield* paste(setup, "Uf0UFURL5", [setup.list], {
          user: "",
        });

        for (const generic of [
          card(stranger, setup.secret),
          card(anonymous, setup.list),
        ]) {
          expect(generic.text).toContain("Shared from Avazal");
          expect(generic.text).not.toContain("Layoff plan");
          expect(generic.text).not.toContain("Launch todo");
          expect(generic.text).not.toContain("private channel");
        }
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a poster who can't see the object gets the generic card with no title, even where the channel's audience could",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const setup = yield* workspaceWithLists("uf07");
        const unlinked = yield* paste(setup, "Uf0UFURL9", [setup.list], {
          user: SLACK.bob,
        });
        yield* Effect.flatMap(
          fake.leave({ channel: setup.launch, user: setup.poster }),
          receive
        );
        const departed = yield* paste(setup, "Uf0UFURLA", [setup.secret]);

        for (const generic of [
          card(unlinked, setup.list),
          card(departed, setup.secret),
        ]) {
          expect(generic.text).toContain("Shared from Avazal");
          expect(generic.text).not.toContain("Launch todo");
          expect(generic.text).not.toContain("Layoff plan");
          expect(generic.text).not.toContain("private channel");
          expect(generic.text).not.toContain("uf07-launch");
        }
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a linked guest still in the Slack channels but on none of Avazal's rosters gets the generic card, though the posting channel's audience could see it",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspaceWithLists("uf08");
        yield* Effect.promise(() =>
          setup.db
            .update(chatMember)
            .set({ isGuest: true })
            .where(
              and(
                eq(chatMember.workspaceId, setup.workspaceId),
                eq(chatMember.externalId, setup.poster)
              )
            )
        );
        yield* Effect.promise(() =>
          setup.db
            .delete(chatConversationMember)
            .where(
              and(
                eq(chatConversationMember.workspaceId, setup.workspaceId),
                eq(chatConversationMember.memberExternalId, setup.poster)
              )
            )
        );
        const cards = yield* paste(setup, "Uf0UFURLB", [setup.list]);

        const generic = card(cards, setup.list);
        expect(generic.text).toContain("Shared from Avazal");
        expect(generic.text).not.toContain("Launch todo");
        expect(generic.text).not.toContain("uf08-team");
      }).pipe(Effect.scoped)
  );

  it.effect("a rate-limited chat.unfurl is retried and lands", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const setup = yield* workspaceWithLists("uf05");
      yield* fake.rateLimit("chat.unfurl", "1 second", { calls: 1 });
      const cards = yield* paste(setup, "Uf0UFURL6", [setup.list]);

      expect(card(cards, setup.list).text).toContain("Launch todo");
    }).pipe(Effect.scoped)
  );

  it.effect(
    "UF-11 a custom emoji deleted after the card was built still reads :name: on the next paste, with no image",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const setup = yield* workspaceWithLists("uf06");
        expect(yield* emojiRows(setup, "partyparrot")).toHaveLength(1);

        const before = yield* paste(setup, "Uf0UFURL7", [setup.shipIt]);
        const { envelope } = yield* fake.pushEvent({
          type: "emoji_changed",
          subtype: "remove",
          names: ["partyparrot"],
          event_ts: "1700000000.000200",
        });
        yield* receive(envelope);
        expect(yield* emojiRows(setup, "partyparrot")).toEqual([]);
        const after = yield* paste(setup, "Uf0UFURL8", [setup.shipIt]);

        for (const shown of [
          card(before, setup.shipIt),
          card(after, setup.shipIt),
        ]) {
          expect(shown.text).toContain(":partyparrot: Ship it");
          for (const image of NO_IMAGE) {
            expect(shown.text).not.toContain(image);
          }
        }
      }).pipe(Effect.scoped)
  );
});
