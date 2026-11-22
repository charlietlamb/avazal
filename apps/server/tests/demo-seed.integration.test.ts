import { expect } from "bun:test";
import { existsSync } from "node:fs";
import { AiStoreLive } from "@avazal/ai/repositories/ai-store";
import { ComposeStoreLive } from "@avazal/ai/repositories/compose/compose-store";
import { DraftStoreLive } from "@avazal/ai/repositories/drafts/draft-store";
import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import {
  ContactEmails,
  Contacts,
} from "@avazal/contacts/repositories/sealing/sealed-tables";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  agentCredential,
  agentRun,
  calendarEvent,
  chatConversation,
  contact,
  contactEmail,
  fileNode,
  mailDraft,
  workItem,
} from "@avazal/db/schema";
import {
  DocumentContentStore,
  makeDocumentContentStore,
} from "@avazal/documents/repositories/content-store";
import { localstackFiles } from "@avazal/documents/testing/testing";
import {
  COMPANIES,
  COMPANY,
  charlie,
  external,
  team,
} from "@avazal/fixtures/story";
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

const PUBLIC = `${import.meta.dir}/../../web/public`;

const STORY_EXTERNAL = Object.values(external);

const contactPhotos = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  const emails = yield* sealed.open(
    ContactEmails,
    yield* Effect.promise(() => db.select().from(contactEmail))
  );
  const contacts = yield* sealed.open(
    Contacts,
    yield* Effect.promise(() => db.select().from(contact))
  );
  const photoOf = new Map(contacts.map((row) => [row.id, row.photoUrl]));
  return new Map(
    emails.map((row) => [row.address, photoOf.get(row.contactId) ?? null])
  );
});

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
      const people = [charlie, ...Object.values(team), ...STORY_EXTERNAL];
      expect(
        [
          COMPANY.domain,
          charlie.email,
          ...Object.values(team).map((p) => p.email),
        ].filter((address) => !address.endsWith(".test"))
      ).toEqual([]);
      expect(STORY_EXTERNAL.length).toBeGreaterThanOrEqual(50);
      expect(
        new Set(STORY_EXTERNAL.map((person) => person.relationship))
      ).toEqual(
        new Set([
          "customer champion",
          "buyer",
          "investor",
          "partner",
          "candidate",
          "vendor",
        ])
      );
      expect(new Set(people.map((person) => person.email)).size).toBe(
        people.length
      );
      expect(
        [
          ...people.map((person) => person.avatar),
          ...Object.values(COMPANIES).map((company) => company.logo),
        ].filter((asset) => !existsSync(`${PUBLIC}${asset}`))
      ).toEqual([]);
      const photos = yield* contactPhotos;
      const storyContacts = people.filter((person) => photos.has(person.email));
      expect(storyContacts.length).toBeGreaterThanOrEqual(12);
      expect(
        storyContacts
          .filter((person) => photos.get(person.email) !== person.avatar)
          .map((person) => person.email)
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
