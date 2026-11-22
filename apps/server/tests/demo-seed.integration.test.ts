import { expect } from "bun:test";
import { AiStoreLive } from "@avazal/ai/repositories/ai-store";
import { ComposeStoreLive } from "@avazal/ai/repositories/compose/compose-store";
import { DraftStoreLive } from "@avazal/ai/repositories/drafts/draft-store";
import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import {
  agentCredential,
  agentRun,
  calendarEvent,
  chatConversation,
  contact,
  fileNode,
  mailDraft,
  workItem,
} from "@avazal/db/schema";
import {
  DocumentContentStore,
  makeDocumentContentStore,
} from "@avazal/documents/repositories/content-store";
import { localstackFiles } from "@avazal/documents/testing/testing";
import { BRANDS, charlie, external, team } from "@avazal/fixtures/story";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { seedChat } from "../src/dev/seed/chat/seed-chat";
import { AgentsSeedLive } from "../src/dev/seed/demo/agents";
import { CalendarSeedLive } from "../src/dev/seed/demo/calendar";
import { ContactsSeedLive } from "../src/dev/seed/demo/contacts";
import { NativeDocumentsLive } from "../src/dev/seed/demo/files";
import { seedDemo } from "../src/dev/seed/demo/seed-demo";
import { seedScenario } from "../src/dev/seed/scenarios";
import { seedOrgWith } from "../src/dev/seed/test-org";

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
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const seedAll = Effect.gen(function* () {
  const cases = seedScenario("demo");
  if (cases === undefined) {
    return yield* Effect.dieMessage("demo scenario is not registered");
  }
  yield* seedOrgWith(cases);
  yield* seedChat("canonical");
  return yield* seedDemo;
});

it.live(Live)("demo seed", (it) => {
  it.effect("every demo surface is populated for the test org", () =>
    Effect.gen(function* () {
      const context = yield* seedAll;
      const db = yield* Database;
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
            .select({ id: agentCredential.id })
            .from(agentCredential)
            .where(eq(agentCredential.organizationId, organizationId))
        ),
        pinned: query(() =>
          db
            .select({ id: contact.id })
            .from(contact)
            .where(eq(contact.pinned, true))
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
        drafts: query(() => db.select({ id: mailDraft.id }).from(mailDraft)),
        work: query(() =>
          db
            .select({ id: workItem.id })
            .from(workItem)
            .where(eq(workItem.organizationId, organizationId))
        ),
        imports: query(() =>
          db
            .select({ completedAt: chatConversation.backfillCompletedAt })
            .from(chatConversation)
            .where(eq(chatConversation.workspaceId, context.chatWorkspaceId))
        ),
      });
      expect(
        [charlie, ...Object.values(team), ...Object.values(external)]
          .map((person) => person.email)
          .concat(Object.values(BRANDS).map((brand) => brand.domain))
          .filter((address) => !address.endsWith(".test"))
      ).toEqual([]);
      expect(counts.credentials).toHaveLength(1);
      expect(counts.pinned).toHaveLength(3);
      expect(
        counts.files.filter((node) => node.kind === "folder")
      ).toHaveLength(4);
      expect(counts.files.filter((node) => node.kind === "file")).toHaveLength(
        8
      );
      expect(counts.events.length).toBeGreaterThan(20);
      expect(counts.drafts).toHaveLength(6);
      expect(counts.work).toHaveLength(6);
      expect(counts.imports.length).toBeGreaterThan(0);
      expect(counts.imports.every((row) => row.completedAt !== null)).toBe(
        true
      );
    })
  );
});
