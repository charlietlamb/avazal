import { ContactProjection } from "@avazal/contacts/services/contact-projection";
import { Database } from "@avazal/db/client";
import { mailAccount, mailDraft } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import {
  type MailAccountId,
  toMailMessageId,
} from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import type { AiJob } from "../../src/domain/jobs";
import { DraftStore } from "../../src/repositories/drafts/draft-store";
import { Classifier } from "../../src/services/classification/classify";
import { DraftReply } from "../../src/services/drafts/draft-reply";
import { makeThreadDraft } from "../../src/services/drafts/thread-draft";
import { deliver } from "../mail-seed";
import { drainAiJobs } from "../pipeline/ai-jobs";
import { connectAccount } from "../pipeline/pipeline-harness";

const OWNER = "Olive Owner <owner@example.com>";

export interface SeededThread {
  readonly accountId: MailAccountId;
  readonly session: Session;
  readonly threadId: string;
}

const userOf = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ userId: mailAccount.userId })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId))
        .then(([row]) => row?.userId ?? "")
    )
  );

export const seedKnownThread = (
  slug: string,
  options: {
    readonly draftsEnabled?: boolean;
    readonly signature?: string;
  } = {}
) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    yield* fake.setSignature(options.signature ?? null);
    const { accountId, organizationId } = yield* connectAccount(slug);
    const userId = yield* userOf(accountId);
    yield* (yield* DraftStore).writeSettings(
      { userId, organizationId },
      {
        draftsEnabled: options.draftsEnabled ?? true,
        instructions: "Sign off as Olive.",
      },
      new Date(0)
    );
    yield* deliver(accountId, {
      id: `${slug}-old`,
      threadId: `${slug}-old-thread`,
      from: OWNER,
      to: "Maya Chen <maya@fund.example>",
      labelIds: ["SENT"],
      headers: { "in-reply-to": "<earlier@fund.example>" },
      subject: "Re: Intro",
      text: "Happy to help, Maya. Talk Thursday.\n\nOn Mon, Maya wrote:\n> intro?",
      minutesAgo: 600,
    });
    yield* (yield* ContactProjection).backfill(accountId);
    yield* deliver(accountId, {
      id: `${slug}-m1`,
      threadId: `${slug}-thread`,
      from: "Maya Chen <maya@fund.example>",
      to: `${OWNER}, Sam <sam@acme.test>`,
      cc: "Jo <jo@fund.example>",
      headers: { "message-id": `<${slug}-m1@fund.example>` },
      subject: "Term sheet",
      text: "Can you sign the term sheet by Friday? When will you send it back?",
      minutesAgo: 30,
    });
    return {
      accountId,
      session: { organizationId, userId },
      threadId: `mthr_${slug}-thread`,
    } satisfies SeededThread;
  });

export const deliverReply = (
  seeded: SeededThread,
  id: string,
  text: string,
  minutesAgo = 5
) =>
  deliver(seeded.accountId, {
    id,
    threadId: seeded.threadId.replace("mthr_", ""),
    from: "Maya Chen <maya@fund.example>",
    to: OWNER,
    headers: { "message-id": `<${id}@fund.example>` },
    subject: "Re: Term sheet",
    text,
    minutesAgo,
  });

export const classifyMessage = (accountId: MailAccountId, messageId: string) =>
  Effect.flatMap(Classifier, (classifier) =>
    classifier.classify({
      _tag: "Classify",
      accountId,
      messageId: toMailMessageId(messageId),
    })
  );

export const runDraftJobs = (jobs: readonly AiJob[]) =>
  Effect.flatMap(DraftReply, (reply) =>
    Effect.forEach(jobs, (job) =>
      job._tag === "Draft" ? reply.run(job) : Effect.succeed("skipped" as const)
    )
  );

export const classifyAndDraft = (accountId: MailAccountId, messageId: string) =>
  Effect.gen(function* () {
    yield* classifyMessage(accountId, messageId);
    const jobs = yield* drainAiJobs;
    return { jobs, results: yield* runDraftJobs(jobs) };
  });

export const draftOf = (seeded: SeededThread) =>
  Effect.map(
    Effect.flatMap(DraftStore, (store) =>
      store.context({
        organizationId: seeded.session.organizationId,
        threadId: seeded.threadId,
      })
    ),
    (context) => context?.draft
  );

export const contextDraftOf = (seeded: SeededThread) =>
  Effect.gen(function* () {
    const toThreadDraft = yield* makeThreadDraft;
    const context = yield* (yield* DraftStore).context({
      organizationId: seeded.session.organizationId,
      threadId: seeded.threadId,
    });
    return yield* toThreadDraft(context, context?.messages ?? []);
  });

export const suggestedRecipientsOf = (seeded: SeededThread) =>
  Effect.map(
    contextDraftOf(seeded),
    (draft) => draft?.recipients ?? { to: [], cc: [] }
  );

export const draftRowCount = (threadId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: mailDraft.id })
        .from(mailDraft)
        .where(eq(mailDraft.threadId, threadId))
        .then((rows) => rows.length)
    )
  );
