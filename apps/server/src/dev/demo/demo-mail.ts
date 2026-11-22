import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import { SANDBOX_PROVIDER_ID } from "@avazal/mail/services/providers/sandbox-provider";
import type { DemoArgs } from "@avazal/schema/dev/demo-triggers";
import { makeId } from "@avazal/schema/ids/make-id";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { and, eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";
import { TEST_OWNER } from "../seed/people";
import { DemoInbox } from "./demo-inbox";
import { DemoTriggerFailed, required } from "./demo-trigger-error";

const NEWSLETTER = "newsletter";

const SNIPPET_LENGTH = 140;

export const sandboxMailbox = Effect.gen(function* () {
  const db = yield* Database;
  const [account] = yield* Effect.promise(() =>
    db
      .select({
        id: mailAccount.id,
        organizationId: mailAccount.organizationId,
      })
      .from(mailAccount)
      .where(
        and(
          eq(mailAccount.provider, SANDBOX_PROVIDER_ID),
          eq(mailAccount.email, TEST_OWNER.email)
        )
      )
  );
  if (account === undefined) {
    return yield* new DemoTriggerFailed({
      reason: "the test org has no sandbox mailbox; run bun run demo:up",
    });
  }
  return {
    accountId: toMailAccountId(account.id),
    organizationId: account.organizationId,
  };
});

export const fireEmail = (args: DemoArgs) =>
  Effect.gen(function* () {
    const from = yield* required(args, "from");
    const subject = yield* required(args, "subject");
    const text = yield* required(args, "body");
    const newsletter = args.kind === NEWSLETTER;
    const { accountId } = yield* sandboxMailbox;
    const providerMessageId = yield* makeId("sandbox_msg");
    const providerThreadId = yield* makeId("sandbox_thr");
    const internalDate = yield* DateTime.nowAsDate;
    const historyId = yield* (yield* DemoInbox).deliver(
      {
        providerMessageId,
        providerThreadId,
        internalDate,
        from,
        to: `${TEST_OWNER.name} <${TEST_OWNER.email}>`,
        cc: "",
        subject,
        snippet: text.replaceAll(/\s+/g, " ").slice(0, SNIPPET_LENGTH),
        labelIds: newsletter
          ? ["INBOX", "UNREAD", "CATEGORY_UPDATES"]
          : ["INBOX", "UNREAD"],
        headers: {
          "message-id": `<${providerMessageId}@demo.avazal.local>`,
          ...(newsletter
            ? { "list-unsubscribe": "<mailto:unsubscribe@demo.avazal.local>" }
            : {}),
        },
        body: { text, html: undefined },
      },
      args.draft
    );
    yield* (yield* MailJobs).enqueue({
      _tag: "Sync",
      accountId,
      historyId: `${historyId}`,
    });
    return `email "${subject}" from ${from}`;
  });
