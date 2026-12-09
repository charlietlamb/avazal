import { expect } from "bun:test";
import { AiStoreLive } from "@avazal/ai/repositories/ai-store";
import { ComposeStoreLive } from "@avazal/ai/repositories/compose/compose-store";
import { DraftStoreLive } from "@avazal/ai/repositories/drafts/draft-store";
import { Calendars } from "@avazal/calendar/repositories/calendars";
import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import {
  agentConnection,
  agentRun,
  calendarEvent,
  chatConversation,
  chatMember,
  chatMessage,
  contact,
  fileNode,
  mailAccount,
  mailDraft,
  mailThread,
  organization,
  workItem,
} from "@avazal/db/schema";
import { TestDatabase } from "@avazal/db/testing/test-database";
import {
  DocumentContentStore,
  makeDocumentContentStore,
} from "@avazal/documents/repositories/content-store";
import { localstackFiles } from "@avazal/documents/testing/testing";
import { customerRequests } from "@avazal/fixtures/customer-requests";
import {
  COMPANY,
  charlie,
  REQUESTS,
  contacts as roster,
  team,
} from "@avazal/fixtures/story";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { MailAccountId } from "@avazal/schema/mail/events";
import { scopesFor } from "@avazal/schema/providers/capability";
import { scopeList } from "@avazal/schema/providers/oauth-scope";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNotNull } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { seedChat } from "../src/dev/seed/chat/seed-chat";
import { AgentsSeedLive } from "../src/dev/seed/demo/agents";
import { CalendarSeedLive } from "../src/dev/seed/demo/calendar";
import { ContactsSeedLive } from "../src/dev/seed/demo/contacts";
import { NativeDocumentsLive } from "../src/dev/seed/demo/files";
import { seedSavedLater } from "../src/dev/seed/demo/saved-later";
import { seedDemo } from "../src/dev/seed/demo/seed-demo";
import { seedWork } from "../src/dev/seed/demo/work";
import { seedScenario } from "../src/dev/seed/scenarios";
import {
  ensureTestOrg,
  seedOrgWith,
  upsertIdentity,
} from "../src/dev/seed/test-org";

const LocalstackContentLive = Layer.scoped(
  DocumentContentStore,
  Effect.flatMap(localstackFiles, ({ files }) =>
    makeDocumentContentStore(files)
  )
);

const Live = Layer.mergeAll(
  MailAccountsLive,
  AiStoreLive,
  ComposeStoreLive,
  DraftStoreLive,
  ChatAccountsLive,
  ChatStoreLive,
  AgentsSeedLive,
  CalendarSeedLive,
  ContactsSeedLive,
  NativeDocumentsLive.pipe(Layer.provideMerge(LocalstackContentLive))
).pipe(
  Layer.provideMerge(MailStoreLive),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const seedAll = Effect.gen(function* () {
  const cases = seedScenario("demo");
  if (cases === undefined) {
    return yield* Effect.dieMessage("demo scenario is not registered");
  }
  yield* seedOrgWith(cases);
  yield* seedChat("demo");
  return yield* seedDemo;
});

const internal = [charlie, ...Object.values(team)];

it.live(TestDatabase)("demo seed prerequisites", (it) => {
  it.effect("missing sandbox chat fails without changing work settings", () =>
    Effect.gen(function* () {
      const now = new Date(yield* Clock.currentTimeMillis);
      const owner = yield* upsertIdentity(now);
      const context = {
        owner,
        now,
        chatWorkspaceId: ChatWorkspaceId.make("chws_missing"),
        mailAccountId: MailAccountId.make("macc_missing"),
      };

      expect(yield* Effect.flip(seedSavedLater(context))).toMatchObject({
        _tag: "DemoUnavailable",
        reason: "demo seed needs the canonical chat account",
      });
      expect(yield* Effect.flip(seedWork(context))).toMatchObject({
        _tag: "DemoUnavailable",
        reason: "demo seed needs the demo sandbox chat",
      });

      const db = yield* Database;
      const [settings] = yield* Effect.promise(() =>
        db
          .select({
            automaticWorkCompletion: organization.automaticWorkCompletion,
          })
          .from(organization)
          .where(eq(organization.id, owner.organizationId))
      );
      expect(settings?.automaticWorkCompletion).toBe(false);
    })
  );
});

it.live(Live)("demo seed", (it) => {
  it.effect("every demo surface is populated for the test org", () =>
    Effect.gen(function* () {
      const context = yield* seedAll;
      const db = yield* Database;
      const calendars = yield* Calendars;
      const organizationId = context.owner.organizationId;
      const query = <A>(run: () => Promise<A>) => Effect.promise(run);

      const runs = yield* query(() =>
        db
          .select({
            state: agentRun.state,
            watch: agentRun.watch,
            createdAt: agentRun.createdAt,
            updatedAt: agentRun.updatedAt,
          })
          .from(agentRun)
          .where(eq(agentRun.organizationId, organizationId))
      );
      expect(runs.map((run) => run.state).sort()).toEqual([
        "done",
        "failed",
        "needs_input",
        "review",
        "review",
        "working",
      ]);
      expect(runs.every((run) => !run.watch)).toBe(true);
      expect(
        runs.every(
          (run) => run.createdAt < run.updatedAt && run.updatedAt <= context.now
        )
      ).toBe(true);

      const counts = yield* Effect.all({
        credentials: query(() =>
          db
            .select({ id: agentConnection.id })
            .from(agentConnection)
            .where(eq(agentConnection.organizationId, organizationId))
        ),
        pinned: query(() =>
          db
            .select({ id: contact.id })
            .from(contact)
            .where(eq(contact.pinned, true))
        ),
        photos: query(() =>
          db
            .select({ id: contact.id })
            .from(contact)
            .where(
              and(
                eq(contact.organizationId, organizationId),
                isNotNull(contact.photoUrl)
              )
            )
        ),
        files: query(() =>
          db
            .select({ kind: fileNode.kind })
            .from(fileNode)
            .where(eq(fileNode.organizationId, organizationId))
        ),
        events: query(() =>
          db.select({ id: calendarEvent.id }).from(calendarEvent)
        ),
        threads: query(() =>
          db
            .select({ count: mailThread.messageCount })
            .from(mailThread)
            .where(eq(mailThread.accountId, context.mailAccountId))
        ),
        drafts: query(() => db.select({ id: mailDraft.id }).from(mailDraft)),
        work: query(() =>
          db
            .select({ list: workItem.sourceListId })
            .from(workItem)
            .where(eq(workItem.organizationId, organizationId))
        ),
        conversations: query(() =>
          db
            .select({
              kind: chatConversation.kind,
              completedAt: chatConversation.backfillCompletedAt,
            })
            .from(chatConversation)
            .where(eq(chatConversation.workspaceId, context.chatWorkspaceId))
        ),
        messages: query(() =>
          db
            .select({ root: chatMessage.threadRootId })
            .from(chatMessage)
            .where(eq(chatMessage.workspaceId, context.chatWorkspaceId))
        ),
        members: query(() =>
          db
            .select({
              id: chatMember.externalId,
              avatar: chatMember.avatarUrl,
            })
            .from(chatMember)
            .where(
              and(
                eq(chatMember.workspaceId, context.chatWorkspaceId),
                eq(chatMember.kind, "person")
              )
            )
        ),
        mailbox: query(() =>
          db
            .select({ scope: mailAccount.scope })
            .from(mailAccount)
            .where(eq(mailAccount.userId, context.owner.userId))
        ),
      });

      expect(
        internal
          .map((person) => person.email)
          .concat(COMPANY.domain)
          .filter((address) => !address.endsWith(".test"))
      ).toEqual([]);
      expect(roster.length).toBeGreaterThanOrEqual(50);
      expect(roster.filter((person) => person.email.endsWith(".test"))).toEqual(
        []
      );
      expect(
        [...internal, ...roster].filter((person) => !person.avatar)
      ).toEqual([]);
      expect(counts.photos.length).toBeGreaterThanOrEqual(
        roster.length + Object.keys(team).length
      );
      expect(counts.members.filter((row) => row.avatar === null)).toEqual([]);

      expect(counts.mailbox).toHaveLength(1);
      expect(scopeList(counts.mailbox[0]?.scope)).toEqual(
        expect.arrayContaining([...scopesFor(["calendar"])])
      );
      expect(yield* calendars.forViewer(context.owner)).toHaveLength(2);
      yield* query(() =>
        db
          .update(mailAccount)
          .set({ status: "Backfilling" })
          .where(eq(mailAccount.id, context.mailAccountId))
      );
      yield* ensureTestOrg;
      expect(yield* calendars.forViewer(context.owner)).toHaveLength(2);

      expect(counts.credentials).toHaveLength(1);
      expect(counts.pinned).toHaveLength(3);
      expect(
        counts.files.filter((node) => node.kind === "folder")
      ).toHaveLength(5);
      expect(counts.files.filter((node) => node.kind === "file")).toHaveLength(
        24
      );
      expect(counts.events.length).toBeGreaterThan(20);
      expect(counts.threads.length).toBeGreaterThanOrEqual(150);
      expect(
        counts.threads.filter((thread) => thread.count > 1).length
      ).toBeGreaterThanOrEqual(75);
      expect(counts.drafts.length).toBeGreaterThanOrEqual(25);
      expect(customerRequests.tasks).toHaveLength(Object.keys(REQUESTS).length);
      expect(
        counts.work.filter((row) => row.list === customerRequests.fileId)
      ).toHaveLength(customerRequests.tasks.length);
      expect(
        counts.conversations.filter((row) => row.kind === "channel").length
      ).toBeGreaterThanOrEqual(10);
      expect(counts.messages.length).toBeGreaterThanOrEqual(500);
      expect(
        counts.messages.filter((row) => row.root !== null).length
      ).toBeGreaterThan(0);
      expect(
        counts.conversations.every((row) => row.completedAt !== null)
      ).toBe(true);
    })
  );
});
