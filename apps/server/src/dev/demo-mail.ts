import { DraftTrigger } from "@avazal/ai/services/drafts/draft-trigger";
import { Database } from "@avazal/db/client";
import { mailMessage } from "@avazal/db/schema";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import { SandboxInbox } from "@avazal/mail/services/providers/sandbox-inbox";
import type { DemoEventOf } from "@avazal/schema/dev/demo";
import { makeId } from "@avazal/schema/ids/make-id";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { formatAddress } from "@avazal/schema/mail/sending/recipient";
import { and, eq } from "drizzle-orm";
import { DateTime, Duration, Effect, Schedule } from "effect";
import { DemoUnavailable } from "./demo-errors";
import { demoMailbox } from "./demo-owner";
import { TEST_OWNER } from "./seed/people";

const INBOX_LABELS = ["INBOX", "UNREAD"];
const WHITESPACE = /\s+/g;
const SNIPPET_CHARS = 200;
const SYNC_WAIT = Schedule.spaced(Duration.millis(250)).pipe(
  Schedule.upTo(Duration.seconds(20))
);

const unsynced = new DemoUnavailable({ reason: "demo email never synced" });

export const makeDemoMail = Effect.gen(function* () {
  const db = yield* Database;
  const inbox = yield* SandboxInbox;
  const jobs = yield* MailJobs;
  const drafts = yield* DraftTrigger;

  const mailbox = Effect.provideService(demoMailbox, Database, db);

  const syncedThread = (accountId: MailAccountId, providerMessageId: string) =>
    Effect.promise(() =>
      db
        .select({ threadId: mailMessage.threadId })
        .from(mailMessage)
        .where(
          and(
            eq(mailMessage.accountId, accountId),
            eq(mailMessage.providerMessageId, providerMessageId)
          )
        )
        .limit(1)
    ).pipe(
      Effect.flatMap(([row]) =>
        row === undefined ? unsynced : Effect.succeed(row.threadId)
      ),
      Effect.retry(SYNC_WAIT)
    );

  const deliver = (email: DemoEventOf<"Email">) =>
    Effect.gen(function* () {
      const row = yield* mailbox;
      const { accountId } = row;
      const providerMessageId = yield* makeId("sandbox_msg");
      const historyId = yield* inbox.deliver(accountId, {
        providerMessageId,
        providerThreadId: yield* makeId("sandbox_thr"),
        from: formatAddress(email.from),
        to: formatAddress(TEST_OWNER),
        cc: "",
        subject: email.subject,
        snippet: email.text
          .replace(WHITESPACE, " ")
          .trim()
          .slice(0, SNIPPET_CHARS),
        labelIds: [...INBOX_LABELS, ...(email.labels ?? [])],
        internalDate: yield* DateTime.nowAsDate,
        headers: {
          "message-id": `<${providerMessageId}@demo.avazal.test>`,
          "content-type": "text/plain",
          ...email.headers,
        },
        body: { text: email.text, html: undefined },
      });
      yield* jobs.enqueue({
        _tag: "Sync",
        accountId,
        historyId: `${historyId}`,
      });
      if (email.draft !== undefined) {
        yield* syncedThread(accountId, providerMessageId).pipe(
          Effect.flatMap((threadId) =>
            drafts.request(
              { organizationId: row.organizationId, userId: row.userId },
              threadId
            )
          ),
          Effect.catchAll(({ reason }) =>
            Effect.logWarning("demo draft not requested").pipe(
              Effect.annotateLogs({ reason })
            )
          ),
          Effect.forkDaemon
        );
      }
    }).pipe(
      Effect.mapError(({ reason }) => new DemoUnavailable({ reason })),
      Effect.withSpan("DemoMail.deliver")
    );

  return { deliver };
});
