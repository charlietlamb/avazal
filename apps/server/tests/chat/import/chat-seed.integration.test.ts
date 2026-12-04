import { expect } from "bun:test";
import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import {
  ChatEvents,
  ChatEventsLive,
} from "@avazal/chat/repositories/chat-events";
import { ChatReads, ChatReadsLive } from "@avazal/chat/repositories/chat-reads";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { ExternalId } from "@avazal/schema/chat/ids";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option } from "effect";
import { seedChat } from "../../../src/dev/seed/chat/seed-chat";

const Live = Layer.mergeAll(
  ChatAccountsLive,
  ChatStoreLive,
  ChatReadsLive,
  ChatEventsLive
).pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

it.live(Live)("chat seed", (it) => {
  it.effect(
    "the sidebar derives unread and mention counts per conversation",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId } = yield* seedChat("canonical");
        const page = Option.getOrThrow(
          yield* (yield* ChatReads).sidebar(owner, workspaceId)
        );
        const counts = Object.fromEntries(
          page.rows.map((row) => [
            row.conversation.name ?? row.conversation.dmMemberId,
            [row.unread, row.mentions],
          ])
        );
        expect(counts).toEqual({
          general: [0, 0],
          design: [2, 1],
          eng: [0, 0],
          "billing-approvals": [0, 0],
          customers: [2, 0],
          leadership: [0, 0],
          "ext-northwind": [1, 0],
          "ext-paylark": [0, 0],
          "ext-skyhook": [0, 0],
          "ext-trackwell": [0, 0],
          U0MAYA: [0, 0],
          U0DANIEL: [0, 0],
          U0PRIYA: [0, 0],
          "Maya, Daniel, Priya": [0, 0],
          U0SARAH: [0, 0],
          U0ANA: [0, 0],
          U0CHARLIE: [0, 0],
        });
        expect(page.rows[0]?.conversation.name).toBe("design");
        expect(page.workspace.name).toBe("Brindle");
        expect(page.workspace.capabilities.linkOut).toBeNull();
        expect(page.members.map((member) => member.name).sort()).toEqual([
          "Ana Ruiz",
          "Charlie Lamb",
          "Daniel Ortiz",
          "Maya Chen",
          "Priya Raman",
          "Sarah Kim",
        ]);
      })
  );

  it.effect(
    "the design stream reads back threads, reactions, files and unfurls",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId } = yield* seedChat("canonical");
        const reads = yield* ChatReads;
        const sidebar = Option.getOrThrow(
          yield* reads.sidebar(owner, workspaceId)
        );
        const design = sidebar.rows.find(
          (row) => row.conversation.name === "design"
        );
        if (design === undefined) {
          return yield* Effect.dieMessage("design missing");
        }
        const page = Option.getOrThrow(
          yield* reads.messages(owner, design.conversation.id, {})
        );
        expect(
          page.messages.map((message) => plainText(message.content))
        ).toEqual([
          "Export script for Harbor is up. Run it against the sandbox first:\nbun run export --tenant harbor \\\n--since 2018-01-01 --format csv",
          "Call notes attached",
          "Northwind signed page is live",
          " new inbox layout — thoughts?",
          "",
        ]);
        const [, notes, signed, layout] = page.messages;
        expect(notes?.files.map((file) => file.title)).toEqual([
          "Harbor PM — call notes.pdf",
        ]);
        expect(page.readCursor?.messageId).toBe(
          notes?.id ?? ExternalId.make("x")
        );
        expect(signed?.thread).toEqual(
          expect.objectContaining({ replyCount: 3, following: true })
        );
        expect(
          signed?.reactions.map((reaction) => [reaction.emoji, reaction.count])
        ).toEqual([
          ["eyes", 2],
          ["white_check_mark", 1],
        ]);
        expect(
          signed?.attachments.map((attachment) => attachment._tag)
        ).toEqual(["Unfurl"]);
        expect(layout?.files[0]?.imageSize).toEqual({
          width: 1440,
          height: 900,
        });
        expect(page.conversation.huddle?.memberIds.length).toBe(3);
        const thread = Option.getOrThrow(
          yield* reads.replies(
            owner,
            design.conversation.id,
            signed?.id ?? ExternalId.make("x")
          )
        );
        expect(thread.replies.map((reply) => plainText(reply.content))).toEqual(
          [
            "Looks good. I'll wire the metrics into the dashboard today.",
            "Copy on the hero needs one more pass, I'll send it over.",
            "Thanks both. Let's walk Northwind through it on Thursday.",
          ]
        );
      })
  );

  it.effect("activity, threads and emoji come from the seeded store", () =>
    Effect.gen(function* () {
      const { owner, workspaceId } = yield* seedChat("canonical");
      const reads = yield* ChatReads;
      const mentions = Option.getOrThrow(
        yield* reads.activity(owner, workspaceId, "mentions")
      );
      expect(
        mentions.items.map((item) => [
          item.kind,
          item.actorId,
          plainText(item.message.content).split("\n")[0],
        ])
      ).toEqual([
        [
          "mention",
          "U0DANIEL",
          "Release checklist for v2.14 Friday billing-api runbook :brindle: @here",
        ],
        ["mention", "U0PRIYA", " new inbox layout — thoughts?"],
        ["mention", "U0TOM", " can you book the venue in  with ?"],
      ]);
      const reactions = Option.getOrThrow(
        yield* reads.activity(owner, workspaceId, "reactions")
      );
      expect(reactions.items.map((item) => [item.emoji, item.actorId])).toEqual(
        [["raised_hands", "U0MAYA"]]
      );
      const threads = Option.getOrThrow(
        yield* reads.threads(owner, workspaceId)
      );
      expect(
        threads.threads.map((thread) => [
          plainText(thread.root.content),
          thread.replies.length,
        ])
      ).toEqual([
        ["", 3],
        ["Deploy approval: billing-api v2.14 to production", 2],
      ]);
      const emoji = Option.getOrThrow(yield* reads.emoji(owner, workspaceId));
      expect(emoji.map((entry) => entry.name)).toEqual(["brindle", "shipit"]);
    })
  );

  it.effect(
    "the feed replays the seed for the owner and reseeding starts clean",
    () =>
      Effect.gen(function* () {
        const first = yield* seedChat("canonical");
        const second = yield* seedChat("canonical");
        expect(second.workspaceId).not.toBe(first.workspaceId);
        const { events } = Option.getOrThrow(
          yield* (yield* ChatEvents).list(second.owner, second.workspaceId, 0)
        );
        expect(events.length).toBeGreaterThan(50);
        const seqs = events.map((event) => event.seq);
        expect(seqs).toEqual([...seqs].sort((left, right) => left - right));
        expect(new Set(seqs).size).toBe(seqs.length);
        const empty = yield* seedChat("empty");
        const sidebar = Option.getOrThrow(
          yield* (yield* ChatReads).sidebar(empty.owner, empty.workspaceId)
        );
        expect(sidebar.rows).toEqual([]);
      })
  );

  it.effect(
    "the demo seeds each partner as a connected org with its own shared channel, reseeded identically",
    () =>
      Effect.gen(function* () {
        const read = Effect.gen(function* () {
          const { owner, workspaceId } = yield* seedChat("demo");
          const page = Option.getOrThrow(
            yield* (yield* ChatReads).sidebar(owner, workspaceId)
          );
          const orgs = new Map(page.orgs.map((org) => [org.externalId, org]));
          return {
            sections: page.sections.map((section) => section.type),
            partners: page.rows
              .filter((row) => row.conversation.shared === "external")
              .map((row) => [
                row.conversation.name,
                (row.externalOrgIds ?? [])
                  .map((id) => orgs.get(id))
                  .filter((org) => org !== undefined && !org.isHome)
                  .map((org) => org?.name),
              ]),
          };
        });
        const first = yield* read;
        expect(first.sections).toEqual([
          "channels",
          "slack_connect",
          "direct_messages",
        ]);
        expect(Object.fromEntries(first.partners)).toEqual({
          nvidia: ["NVIDIA"],
          shopify: ["Shopify"],
          figma: ["Figma"],
          stripe: ["Stripe"],
          vercel: ["Vercel"],
        });
        expect(yield* read).toEqual(first);
      })
  );

  it.effect("a stranger cannot read the seeded workspace", () =>
    Effect.gen(function* () {
      const { workspaceId } = yield* seedChat("canonical");
      const stranger = { organizationId: "org_other", userId: "usr_other" };
      expect(
        Option.isNone(yield* (yield* ChatReads).sidebar(stranger, workspaceId))
      ).toBe(true);
    })
  );
});
