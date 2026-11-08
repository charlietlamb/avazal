import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { account, mailAccount, mailMessage } from "@avazal/db/schema";
import { DeliveryFailures } from "@avazal/deliverability/repositories/delivery-failures";
import { RecipientSuppressions } from "@avazal/deliverability/repositories/recipient-suppressions";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import { MailMessages } from "@avazal/mail/repositories/sealing/sealed-tables";
import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import {
  ForwardAttachments,
  ForwardAttachmentsLive,
} from "@avazal/mail/services/attachments/forward-attachments";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { makeFetch } from "../../src/app";
import { ApiHarness, apiClient } from "../api-client";
import { outboxRow } from "../send/outbox-rows";
import { sendCompose } from "../send/send-api-calls";
import {
  API_ORIGIN,
  accountState,
  connectWithSession,
  events,
} from "../worker/worker-harness";
import { bucketObjects, recordQueueSends } from "./at-rest-probes";

const CANARY = "zebracanary";
const canary = (part: string) => `${CANARY}${part}`;

const SENDER = `${canary("-from")}@sender.example`;
const SENDER_NAME = canary(" fromname");
const COPIED = `${canary("-cc")}@sender.example`;
const ALSO_TO = `${canary("-alsoto")}@sender.example`;
const RFC822_ID = `<${canary("-mid")}@sender.example>`;
const RECEIVED_FILE = `${canary("receivedfile")}.pdf`;
const RECEIVED_BYTES = canary("receivedbytes");
const GONE = `${canary("-gone")}@northwind.example`;
const DIAGNOSTIC = `550-5.1.1 ${canary("diagnostic")} does not exist`;
const UPLOADED_FILE = `${canary("uploadfile")}.txt`;
const UPLOADED_BYTES = canary("uploadbytes");
const LABEL = "Label_7";
const ID_OR_ENUM = /^[\w.:+-]*$/;
const SEALED_IN_PHASE_5 = new Set(["mail_compose_drafts"]);

const leafStrings = (value: unknown): string[] => {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(leafStrings);
  }
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(leafStrings);
  }
  return [];
};

const leaksIn = (table: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db.execute<{ row: string }>(
        sql.raw(`SELECT t::text AS row FROM ${table} t`)
      )
    );
    const hex = Buffer.from(CANARY).toString("hex");
    return {
      table,
      rows: rows.rows.length,
      leaks: rows.rows.filter(
        ({ row }) => row.toLowerCase().includes(CANARY) || row.includes(hex)
      ).length,
    };
  });

const mailTables = Effect.gen(function* () {
  const db = yield* Database;
  const result = yield* Effect.promise(() =>
    db.execute<{ table_name: string }>(
      sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'mail\\_%' ORDER BY table_name`
    )
  );
  return result.rows
    .map((row) => row.table_name)
    .filter((table) => !SEALED_IN_PHASE_5.has(table));
});

const rawGet = (cookie: string, path: string) =>
  Effect.flatMap(makeFetch, (fetch) =>
    Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API_ORIGIN}${path}`, { headers: { cookie } })
      );
      return {
        status: response.status,
        bytes: Buffer.from(await response.arrayBuffer()).toString("utf8"),
      };
    })
  ).pipe(Effect.scoped);

const revokeGrant = (accountId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    yield* (yield* GmailFake).revokeToken();
    yield* Effect.promise(async () => {
      const [owner] = await db
        .select({ userId: mailAccount.userId })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId));
      await db
        .update(account)
        .set({ accessTokenExpiresAt: new Date(Date.now() - 60_000) })
        .where(eq(account.userId, owner?.userId ?? ""));
      await db
        .update(mailAccount)
        .set({
          tokenFailures: 2,
          tokenFailingSince: new Date(Date.now() - 16 * 60_000),
        })
        .where(eq(mailAccount.id, accountId));
    });
  });

it.live(ApiHarness, 180_000)("mail at rest", (it) => {
  it.effect(
    "synced, sent, bounced and uploaded mail is sealed in Postgres and S3 and reads back through the API",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* GmailFake;
        const store = yield* MailStore;
        const queued = yield* recordQueueSends;
        const { accountId, session } = yield* connectWithSession("atrest");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const call = yield* apiClient(session);
        const cookie = session.jar.header();

        const received = yield* fake.deliver({
          from: `${SENDER_NAME} <${SENDER}>`,
          to: `Owner <${fake.emailAddress}>, ${canary(" alsotoname")} <${ALSO_TO}>`,
          cc: `${canary(" ccname")} <${COPIED}>`,
          subject: canary("subject"),
          text: canary("body"),
          html: `<p>${canary("html")}</p>`,
          snippet: canary("snippet"),
          messageId: RFC822_ID,
          headers: { "X-Custom": canary("headervalue") },
          labelIds: ["INBOX", "UNREAD", LABEL],
          files: [
            {
              filename: RECEIVED_FILE,
              contentType: "application/pdf",
              data: Buffer.from(RECEIVED_BYTES).toString("base64url"),
            },
          ],
        });
        yield* (yield* MailJobs).enqueue({
          _tag: "Sync",
          accountId,
          historyId: String(received.historyId),
        });
        const [stored] = yield* eventually(
          Effect.promise(() =>
            db
              .select({ id: mailMessage.id, threadId: mailMessage.threadId })
              .from(mailMessage)
              .where(
                and(
                  eq(mailMessage.accountId, accountId),
                  eq(mailMessage.providerMessageId, received.id)
                )
              )
          ),
          (rows) => rows.length === 1
        );
        const threadId = stored?.threadId ?? "";
        const messageId = stored?.id ?? "";
        const detail = yield* eventually(
          call(`/v1/mail/threads/${threadId}`),
          (response) => response.body?.messages?.[0]?.text !== undefined
        );

        const upload = yield* call("/v1/mail/attachments", {
          method: "POST",
          body: JSON.stringify({
            filename: UPLOADED_FILE,
            contentType: "text/plain",
            size: UPLOADED_BYTES.length,
          }),
        });
        const put = yield* call(upload.body.url, {
          method: "PUT",
          headers: upload.body.headers,
          body: new Blob([Buffer.from(UPLOADED_BYTES)]),
        });
        yield* fake.bounce(GONE, { status: "5.1.1", diagnostic: DIAGNOSTIC });
        const created = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({
            to: [`${canary(" gonename")} <${GONE}>`],
            cc: [],
            bcc: [],
            subject: canary("sentsubject"),
            body: canary("sentbody"),
            attachments: [upload.body.attachment],
          }),
        });
        const sent = yield* sendCompose(call, created.body.id);
        yield* eventually(
          outboxRow(sent.body.outboxId),
          (row) => row?.status === "sent"
        );
        yield* (yield* MailJobs).enqueue({ _tag: "Sync", accountId });
        const failures = yield* eventually(
          (yield* DeliveryFailures).since(accountId, new Date(0)),
          (rows) => rows.length > 0
        );
        const sentRow = yield* outboxRow(sent.body.outboxId);
        const suppression = yield* (yield* RecipientSuppressions).get(
          accountId,
          GONE.toUpperCase()
        );

        const later = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({
            to: [
              `${canary(" latername")} <${canary("-later")}@client.example>`,
            ],
            cc: [],
            bcc: [],
            subject: canary("latersubject"),
            body: canary("laterbody"),
          }),
        });
        yield* sendCompose(
          call,
          later.body.id,
          new Date(Date.now() + 3_600_000).toISOString()
        );
        const scheduled = yield* call("/v1/mail/outbox?status=scheduled");

        const owner = yield* Effect.promise(async () => {
          const [row] = await db
            .select({
              organizationId: mailAccount.organizationId,
              userId: mailAccount.userId,
            })
            .from(mailAccount)
            .where(eq(mailAccount.id, accountId));
          return {
            organizationId: row?.organizationId ?? "",
            userId: row?.userId ?? "",
          };
        });
        const forwarded = yield* Effect.flatMap(
          ForwardAttachments,
          (forwarding) =>
            forwarding.collect(owner, {
              accountId,
              providerMessageId: received.id,
            })
        ).pipe(Effect.provide(ForwardAttachmentsLive));
        const attachments = yield* AttachmentStore;
        const uploadedBack = yield* attachments.get(upload.body.attachment.key);
        const forwardedBack = yield* Effect.forEach(forwarded, ({ key }) =>
          attachments.get(key)
        );
        const download = yield* rawGet(
          cookie,
          `/v1/mail/messages/${messageId}/attachments/0`
        );

        yield* revokeGrant(accountId);
        const doomed = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({
            to: [`${canary("-doomed")}@client.example`],
            cc: [],
            bcc: [],
            subject: canary("failedsubject"),
            body: canary("failedbody"),
          }),
        });
        const failedSend = yield* sendCompose(call, doomed.body.id);
        const failedRow = yield* eventually(
          outboxRow(failedSend.body.outboxId),
          (row) => row?.status === "failed",
          30_000
        );
        const feed = yield* call(
          `/v1/mail/events/list?accountId=${accountId}&after=0`
        );

        const fromSender = yield* (yield* SealedTables).lookup(
          MailMessages,
          "fromLookup",
          accountId,
          SENDER.toUpperCase()
        );
        const byRfc822 = yield* store.messageByRfc822Id(accountId, RFC822_ID);
        const bySender = yield* Effect.promise(() =>
          db
            .select({ id: mailMessage.id })
            .from(mailMessage)
            .where(and(eq(mailMessage.accountId, accountId), fromSender))
        );
        const [sentMessage] = yield* Effect.promise(() =>
          db
            .select({ id: mailMessage.id })
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                sql`'SENT' = ANY(${mailMessage.providerLabels})`
              )
            )
        );

        const scans = yield* Effect.forEach(yield* mailTables, leaksIn);
        const objects = yield* bucketObjects;
        const eventLog = yield* events(accountId);
        const jobBodies = yield* queued.bodies;

        expect(put.status).toBe(204);
        expect(scans.filter(({ leaks }) => leaks > 0)).toEqual([]);
        expect(
          Object.fromEntries(
            scans
              .filter(({ table }) =>
                [
                  "mail_messages",
                  "mail_threads",
                  "mail_message_bodies",
                  "mail_outbox",
                  "mail_events",
                  "mail_delivery_failures",
                  "mail_recipient_suppressions",
                ].includes(table)
              )
              .map(({ table, rows }) => [table, rows > 0])
          )
        ).toEqual({
          mail_messages: true,
          mail_threads: true,
          mail_message_bodies: true,
          mail_outbox: true,
          mail_events: true,
          mail_delivery_failures: true,
          mail_recipient_suppressions: true,
        });
        expect(objects.length).toBe(2);
        expect(objects.filter(({ bytes }) => bytes.includes(CANARY))).toEqual(
          []
        );

        expect({
          subject: detail.body.thread.subject,
          snippet: detail.body.thread.snippet,
          from: detail.body.messages[0].from,
          fromEmail: detail.body.messages[0].fromEmail,
          to: detail.body.messages[0].to,
          cc: detail.body.messages[0].cc,
          text: detail.body.messages[0].text,
          attachments: detail.body.messages[0].attachments,
        }).toEqual({
          subject: canary("subject"),
          snippet: canary("snippet"),
          from: SENDER_NAME,
          fromEmail: SENDER,
          to: `Owner <${fake.emailAddress}>, ${canary(" alsotoname")} <${ALSO_TO}>`,
          cc: `${canary(" ccname")} <${COPIED}>`,
          text: canary("body"),
          attachments: [
            {
              filename: RECEIVED_FILE,
              contentType: "application/pdf",
              size: RECEIVED_BYTES.length,
            },
          ],
        });
        expect(detail.body.messages[0].html).toContain(canary("html"));
        expect(download).toEqual({ status: 200, bytes: RECEIVED_BYTES });
        expect(Buffer.from(uploadedBack).toString("utf8")).toBe(UPLOADED_BYTES);
        expect(
          forwardedBack.map((bytes) => Buffer.from(bytes).toString("utf8"))
        ).toEqual([RECEIVED_BYTES]);
        expect(
          scheduled.body.map(
            ({ subject, body }: { subject: string; body: string }) => ({
              subject,
              body,
            })
          )
        ).toEqual([
          { subject: canary("latersubject"), body: canary("laterbody") },
        ]);
        expect(sentRow?.lastError).toBeNull();
        expect(failedRow?.lastError).toEqual({ _tag: "ReconnectRequired" });
        expect(
          feed.body.events
            .filter(
              (entry: { type: string; payload: { status?: string } }) =>
                entry.type === "outbox.updated" &&
                entry.payload.status === "failed"
            )
            .map((entry: { payload: { outboxId: string; error: unknown } }) => [
              entry.payload.outboxId,
              entry.payload.error,
            ])
        ).toEqual([[failedSend.body.outboxId, { _tag: "ReconnectRequired" }]]);

        expect(String(Option.getOrNull(byRfc822))).toBe(messageId);
        expect(bySender.map(({ id }) => id)).toEqual([messageId]);
        expect(
          failures.map((failure) => ({
            recipient: failure.recipient,
            diagnostic: failure.diagnostic,
            sentMessageId: failure.sentMessageId,
            outboxId: failure.outboxId,
          }))
        ).toEqual([
          {
            recipient: GONE,
            diagnostic: DIAGNOSTIC,
            sentMessageId: sentMessage?.id ?? "",
            outboxId: sent.body.outboxId,
          },
        ]);
        expect(
          Option.map(suppression, ({ address, reason }) => ({
            address,
            reason,
          }))
        ).toEqual(Option.some({ address: GONE, reason: "hard_bounce" }));

        expect(
          eventLog.filter((event) =>
            JSON.stringify(event.payload).toLowerCase().includes(CANARY)
          )
        ).toEqual([]);
        expect([...new Set(eventLog.map(({ type }) => type))].sort()).toEqual([
          "mailbox.status_changed",
          "message.ready",
          "message.synced",
          "outbox.updated",
        ]);
        expect(
          [...new Set(jobBodies.map((body) => JSON.parse(body)._tag))].sort()
        ).toEqual([
          "BackfillContacts",
          "BackfillPage",
          "CheckSendingDomains",
          "DeliverOutbox",
          "HydrateMessages",
          "ProjectContacts",
          "RenewWatch",
          "Sync",
        ]);
        expect(
          [
            ...eventLog.flatMap(({ payload }) => leafStrings(payload)),
            ...jobBodies.flatMap((body) => leafStrings(JSON.parse(body))),
          ].filter((value) => !ID_OR_ENUM.test(value))
        ).toEqual([]);
        expect(
          jobBodies.filter((body) => body.toLowerCase().includes(CANARY))
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
