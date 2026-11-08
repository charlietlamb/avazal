import { AiStore } from "@avazal/ai/repositories/ai-store";
import { ComposeStore } from "@avazal/ai/repositories/compose/compose-store";
import { DraftStore } from "@avazal/ai/repositories/drafts/draft-store";
import { LabelStore } from "@avazal/ai/repositories/labels/label-store";
import { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailMessage,
  mailMessageBody,
  member,
  memberSettings,
  organization,
  smartLabel,
  user,
} from "@avazal/db/schema";
import { MailAccounts } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import {
  SANDBOX_CURSOR,
  SANDBOX_PROVIDER_ID,
} from "@avazal/mail/services/providers/sandbox-provider";
import { makeBrandedId, makeId } from "@avazal/schema/ids/make-id";
import { ComposeDraftId } from "@avazal/schema/mail/ai";
import { MailAccountId } from "@avazal/schema/mail/events";
import { Recipient } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Cause, Clock, Duration, Effect, Option, Schema } from "effect";
import { isKeyFailure } from "../../worker/key-defect";
import { SEED_CASES } from "./cases";
import { TEST_ORGANIZATION, TEST_OWNER } from "./people";
import { refuseRealConnections, sandboxMailboxes } from "./sandbox-connections";
import type { Person, SeedCases, SeedLabel } from "./seed-case";
import { writeThread } from "./write-thread";

const seedRecipient = (who: Person) =>
  Schema.decodeUnknownSync(Recipient)({ email: who.email, name: who.name });

const WATCH_LIFETIME = Duration.days(7);

export const upsertIdentity = (now: Date) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const ids = yield* Effect.all({
      user: makeId("usr"),
      organization: makeId("org"),
      member: makeId("mem"),
    });
    return yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        const [owner] = await tx
          .insert(user)
          .values({
            id: ids.user,
            name: TEST_OWNER.name,
            email: TEST_OWNER.email,
            emailVerified: true,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: user.email,
            set: { name: TEST_OWNER.name, emailVerified: true },
          })
          .returning({ id: user.id });
        const [company] = await tx
          .insert(organization)
          .values({
            id: ids.organization,
            ...TEST_ORGANIZATION,
            createdAt: now,
          })
          .onConflictDoUpdate({
            target: organization.slug,
            set: { name: TEST_ORGANIZATION.name },
          })
          .returning({ id: organization.id });
        if (!(owner && company)) {
          throw new Error("test identity upsert returned no rows");
        }
        await tx
          .insert(member)
          .values({
            id: ids.member,
            organizationId: company.id,
            userId: owner.id,
            role: "owner",
            createdAt: now,
          })
          .onConflictDoNothing();
        return { userId: owner.id, organizationId: company.id } as Session;
      })
    );
  });

const resetMail = (owner: Session) =>
  Effect.gen(function* () {
    const db = yield* Database;
    yield* refuseRealConnections(owner.organizationId);
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx
          .delete(mailAccount)
          .where(sandboxMailboxes(owner.organizationId));
        await tx.delete(smartLabel).where(eq(smartLabel.userId, owner.userId));
        await tx
          .update(memberSettings)
          .set({
            aiDraftsEnabled: false,
            aiInstructions: null,
            aiLabelsSeededAt: null,
          })
          .where(eq(memberSettings.userId, owner.userId));
      })
    );
  });

const connectSandbox = (owner: Session, now: Date) =>
  Effect.gen(function* () {
    const accounts = yield* MailAccounts;
    const store = yield* MailStore;
    const accountId = yield* accounts.create({
      id: yield* makeBrandedId(MailAccountId, "macc"),
      organizationId: owner.organizationId,
      userId: owner.userId,
      authAccountId: null,
      provider: SANDBOX_PROVIDER_ID,
      email: TEST_OWNER.email,
      scope: null,
      now,
    });
    if (accountId === undefined) {
      return yield* Effect.dieMessage("test sandbox mailbox already exists");
    }
    yield* accounts.applySignal(accountId, { _tag: "BackfillStarted" }, now);
    yield* store.initCursor(accountId, SANDBOX_CURSOR, now);
    yield* store.setBackfill(
      accountId,
      { pageToken: null, completed: true },
      now
    );
    yield* store.setWatchExpiry(
      accountId,
      new Date(now.getTime() + Duration.toMillis(WATCH_LIFETIME)),
      now
    );
    yield* accounts.applySignal(accountId, { _tag: "BackfillCompleted" }, now);
    const account = yield* store.load(accountId);
    if (account === undefined) {
      return yield* Effect.dieMessage("sandbox account vanished");
    }
    return account;
  });

export const seedOrgWith = (cases: SeedCases) =>
  Effect.gen(function* () {
    const now = new Date(yield* Clock.currentTimeMillis);
    const owner = yield* upsertIdentity(now);
    yield* resetMail(owner);
    const account = yield* connectSandbox(owner, now);
    const labels = yield* (yield* LabelStore).list(owner);
    yield* (yield* DraftStore).writeSettings(
      owner,
      { draftsEnabled: true, instructions: "" },
      now
    );
    const mailbox = {
      account,
      owner: TEST_OWNER,
      now,
      labels: new Map(
        labels.map((label) => [label.name as SeedLabel, label.id] as const)
      ),
    };
    yield* Effect.forEach(cases.threads, (thread) =>
      writeThread(mailbox, thread)
    );
    const ai = yield* AiStore;
    yield* Effect.forEach(cases.senderOverrides, (override) =>
      ai.writeOverride({
        organizationId: owner.organizationId,
        accountId: account.accountId,
        senderEmail: override.email,
        action: override.action,
        now,
      })
    );
    const compose = yield* ComposeStore;
    yield* Effect.forEach(cases.compose, (draft) =>
      Effect.gen(function* () {
        yield* compose.insert(owner, {
          id: yield* makeBrandedId(ComposeDraftId, "mcmp"),
          accountId: account.accountId,
          fields: {
            from: null,
            to: draft.to.map(seedRecipient),
            cc: [],
            bcc: [],
            subject: draft.subject,
            body: draft.body,
            attachments: [],
          },
          now,
        });
      })
    );
    yield* Effect.logInfo("test org seeded").pipe(
      Effect.annotateLogs({
        organizationId: owner.organizationId,
        accountId: account.accountId,
        threads: cases.threads.length,
      })
    );
    return owner;
  }).pipe(Effect.withSpan("DevSeed.seedTestOrg"));

export const seedTestOrg = seedOrgWith(SEED_CASES);

const seededOwner = Effect.gen(function* () {
  const db = yield* Database;
  const [row] = yield* Effect.promise(() =>
    db
      .select({
        userId: user.id,
        organizationId: organization.id,
      })
      .from(user)
      .innerJoin(member, eq(member.userId, user.id))
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .innerJoin(
        mailAccount,
        and(
          eq(mailAccount.organizationId, organization.id),
          eq(mailAccount.provider, SANDBOX_PROVIDER_ID),
          eq(mailAccount.status, "Live")
        )
      )
      .where(
        and(
          eq(user.email, TEST_OWNER.email),
          eq(organization.slug, TEST_ORGANIZATION.slug)
        )
      )
      .limit(1)
  );
  return row as Session | undefined;
});

const opensUnderCurrentKeys = (owner: Session) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [sealed] = yield* Effect.promise(() =>
      db
        .select({ threadId: mailMessage.threadId })
        .from(mailMessageBody)
        .innerJoin(mailMessage, eq(mailMessage.id, mailMessageBody.messageId))
        .where(eq(mailMessageBody.organizationId, owner.organizationId))
        .limit(1)
    );
    if (sealed === undefined) {
      return true;
    }
    return yield* (yield* AiStore).threadMessages(sealed.threadId).pipe(
      Effect.as(true),
      Effect.catchSomeDefect((defect) =>
        isKeyFailure(defect)
          ? Option.some(
              Effect.logWarning(
                "test org was sealed under keys this KMS cannot open, reseeding",
                Cause.die(defect)
              ).pipe(Effect.as(false))
            )
          : Option.none()
      )
    );
  });

export const ensureTestOrg = Effect.gen(function* () {
  const existing = yield* seededOwner;
  if (existing && (yield* opensUnderCurrentKeys(existing))) {
    return existing;
  }
  return yield* seedTestOrg;
}).pipe(Effect.withSpan("DevSeed.ensureTestOrg"));
