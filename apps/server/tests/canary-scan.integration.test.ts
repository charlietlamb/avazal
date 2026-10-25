import { expect } from "bun:test";
import { DraftStore } from "@avazal/ai/draft-store";
import { ContactJobs } from "@avazal/contacts/contact-jobs";
import { PeopleSync } from "@avazal/contacts/people-sync";
import { Database } from "@avazal/db/client";
import { mailAccount, mailMessage } from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import { MailAccounts } from "@avazal/mail/mail-accounts";
import { MailJobs } from "@avazal/mail/mail-jobs";
import { CalendarDate } from "@avazal/schema/calendar";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { scopesFor } from "@avazal/schema/deliverability";
import { Draft, DraftId } from "@avazal/schema/mail-ai";
import { SlackFake } from "@avazal/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Random } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import { recordQueueSends } from "./at-rest-probes";
import { canaryNeedles, classify, formsIn, scanDump } from "./canary-scan";
import {
  bucketContents,
  captureConsole,
  pgDumpData,
  queuedMessages,
} from "./canary-sources";
import { connectSlack, SLACK, uploadForm } from "./chat-write-harness";
import { outboxRow } from "./outbox-rows";
import { sendCompose } from "./send-api-calls";
import { connectWithCalendar, eventually } from "./worker-harness";

const READABLE_BY_DESIGN: ReadonlyMap<string, string> = new Map([
  ["user", "better-auth queries users by email and name"],
  ["session", "better-auth looks sessions up by token"],
  ["account", "better-auth stores provider accounts and tokens by value"],
  ["organization", "better-auth queries organizations by slug and name"],
  ["member", "better-auth joins members by user and organization"],
  ["invitation", "better-auth looks invitations up by email"],
  ["verification", "better-auth looks verifications up by identifier"],
]);

const SEEDED_TABLES = [
  "chat_messages",
  "chat_files",
  "chat_members",
  "chat_conversations",
  "chat_usergroups",
  "chat_drafts",
  "chat_preferences",
  "mail_messages",
  "mail_threads",
  "mail_message_bodies",
  "mail_outbox",
  "mail_delivery_failures",
  "mail_recipient_suppressions",
  "ai_settings",
  "mail_drafts",
  "mail_compose_drafts",
  "sender_overrides",
  "smart_labels",
  "smart_label_overrides",
  "contacts",
  "contact_emails",
  "contact_interactions",
  "people_profiles",
  "calendar_calendars",
  "calendar_events",
  "calendar_holds",
];

const section = (text: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
});

const inDays = (days: number, hour: number) => {
  const at = new Date(Date.now() + days * 86_400_000);
  at.setUTCHours(hour, 0, 0, 0);
  return at;
};

const toCalendarDate = (at: Date) =>
  CalendarDate.make(at.toISOString().slice(0, 10));

it.live(ApiHarness, 300_000)("canary scan", (it) => {
  it.effect(
    "no canary from chat, mail, AI, contacts or calendar reaches Postgres, S3, SQS or the logs in plaintext",
    () =>
      Effect.gen(function* () {
        const logs = yield* captureConsole;
        const sent = yield* recordQueueSends;
        const prefix = `cnry${(yield* Random.nextIntBetween(0, 2 ** 31)).toString(36)}x`;
        const canary = (field: string) => `${prefix}${field}`;
        const address = (field: string, domain = "client.example") =>
          `${canary(field)}@${domain}`;
        const db = yield* Database;
        const gmail = yield* GmailFake;
        const slack = yield* SlackFake;

        const pal = "U0CNRYPAL";
        const chatChannel = "C0CNRY";
        const chatSlug = "canary-chat";
        const chatMember = "U0CANARYCHAT";
        yield* slack.addUser({
          id: pal,
          name: canary("handle"),
          realName: canary("realname"),
          displayName: canary("displayname"),
          email: address("memberemail", "fake.example"),
          title: canary("membertitle"),
        });
        yield* slack.addConversation({
          id: chatChannel,
          kind: "public_channel",
          name: canary("channel"),
          topic: canary("topic"),
          purpose: canary("purpose"),
          members: [SLACK.alice, SLACK.bob, pal, chatMember],
        });
        yield* slack.post({
          channel: chatChannel,
          user: pal,
          text: canary("syncedmessage"),
        });
        yield* slack.addUsergroup({
          id: "S0CNRY",
          handle: canary("grouphandle"),
          name: canary("groupname"),
          description: canary("groupdescription"),
          users: [pal],
        });

        const meetingStart = inDays(2, 15);
        yield* gmail.calendar.addCalendar({
          id: "team-canary@group.calendar.google.com",
          summary: canary("calendarname"),
        });
        yield* gmail.calendar.addEvent(gmail.emailAddress, {
          summary: canary("eventtitle"),
          description: canary("eventdescription"),
          location: canary("eventlocation"),
          attendees: [{ email: address("attendee") }],
          hangoutLink: `https://meet.google.com/${canary("meet")}`,
          start: { dateTime: meetingStart.toISOString() },
          end: {
            dateTime: new Date(
              meetingStart.getTime() + 1_800_000
            ).toISOString(),
          },
        });
        yield* gmail.people.addConnection({
          name: canary("personname"),
          email: address("person"),
          emails: [address("person"), address("personalt")],
          company: canary("company"),
          title: canary("persontitle"),
          photoUrl: `https://photos.example/${canary("photo")}.png`,
        });

        const { accountId, session } = yield* connectWithCalendar("canary");
        const call = yield* apiClient(session);
        const [granted] = yield* Effect.promise(() =>
          db
            .select({ scope: mailAccount.scope })
            .from(mailAccount)
            .where(eq(mailAccount.id, accountId))
        );
        yield* (yield* MailAccounts).recordGrant(
          accountId,
          [granted?.scope, ...scopesFor(["contacts"])].join(" ")
        );
        yield* (yield* PeopleSync).sync(accountId).pipe(Effect.orDie);

        const sender = address("from", "sender.example");
        const received = yield* gmail.deliver({
          from: `${canary(" fromname")} <${sender}>`,
          to: `Owner <${gmail.emailAddress}>`,
          cc: `${canary(" ccname")} <${address("cc", "sender.example")}>`,
          subject: canary("subject"),
          text: canary("body"),
          html: `<p>${canary("html")}</p>`,
          snippet: canary("snippet"),
          messageId: `<${canary("mid")}@sender.example>`,
          headers: { "X-Custom": canary("header") },
          labelIds: ["INBOX", "UNREAD"],
          files: [
            {
              filename: `${canary("receivedfile")}.pdf`,
              contentType: "application/pdf",
              data: Buffer.from(canary("receivedbytes")).toString("base64url"),
            },
          ],
        });
        const mailJobs = yield* MailJobs;
        yield* mailJobs.enqueue({
          _tag: "Sync",
          accountId,
          historyId: String(received.historyId),
        });
        const [stored] = yield* eventually(
          Effect.promise(() =>
            db
              .select({
                id: mailMessage.id,
                threadId: mailMessage.threadId,
                organizationId: mailMessage.organizationId,
              })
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

        const upload = yield* call("/v1/mail/attachments", {
          method: "POST",
          body: JSON.stringify({
            filename: `${canary("uploadfile")}.txt`,
            contentType: "text/plain",
            size: canary("uploadbytes").length,
          }),
        });
        const put = yield* call(upload.body.url, {
          method: "PUT",
          headers: upload.body.headers,
          body: new Blob([Buffer.from(canary("uploadbytes"))]),
        });
        const gone = address("gone", "northwind.example");
        yield* gmail.bounce(gone, {
          status: "5.1.1",
          diagnostic: `550-5.1.1 ${canary("diagnostic")} does not exist`,
        });
        const compose = (fields: {
          readonly to: string;
          readonly subject: string;
          readonly body: string;
          readonly attachments?: readonly unknown[];
        }) =>
          call("/v1/mail/compose", {
            method: "POST",
            body: JSON.stringify({
              to: [fields.to],
              cc: [],
              bcc: [],
              subject: fields.subject,
              body: fields.body,
              attachments: fields.attachments ?? [],
            }),
          });
        const recipient = address("recipient");
        const outgoing = yield* compose({
          to: `${canary(" recipientname")} <${recipient}>`,
          subject: canary("sentsubject"),
          body: canary("sentbody"),
          attachments: [upload.body.attachment],
        });
        const sentMail = yield* sendCompose(call, outgoing.body.id);
        const bounced = yield* compose({
          to: `${canary(" gonename")} <${gone}>`,
          subject: canary("bouncedsubject"),
          body: canary("bouncedbody"),
        });
        const bouncedMail = yield* sendCompose(call, bounced.body.id);
        yield* eventually(
          Effect.all([
            outboxRow(sentMail.body.outboxId),
            outboxRow(bouncedMail.body.outboxId),
          ]),
          (rows) => rows.every((row) => row?.status === "sent"),
          30_000
        );
        const later = yield* compose({
          to: address("later"),
          subject: canary("latersubject"),
          body: canary("laterbody"),
        });
        const scheduled = yield* sendCompose(
          call,
          later.body.id,
          new Date(Date.now() + 3_600_000).toISOString()
        );
        const unsent = yield* compose({
          to: address("unsent"),
          subject: canary("composesubject"),
          body: canary("composebody"),
        });
        yield* mailJobs.enqueue({ _tag: "Sync", accountId });

        const aiSettings = yield* call("/v1/mail/settings/ai", {
          method: "PUT",
          body: JSON.stringify({
            draftsEnabled: true,
            instructions: canary("instructions"),
          }),
        });
        const label = yield* call("/v1/mail/labels", {
          method: "POST",
          body: JSON.stringify({
            name: canary("labelname"),
            description: canary("labeldescription"),
            color: "teal",
          }),
        });
        const senderOverride = yield* call(
          `/v1/mail/senders/${encodeURIComponent(sender)}/override`,
          {
            method: "PUT",
            body: JSON.stringify({
              accountId,
              override: { _tag: "SkipInbox" },
            }),
          }
        );
        const labelOverride = yield* call(
          `/v1/mail/threads/${threadId}/labels/${label.body?.id}`,
          { method: "PUT", body: JSON.stringify({ apply: true }) }
        );

        const draftId = DraftId.make("mdrf_canary");
        const slotStart = inDays(3, 16);
        yield* (yield* DraftStore).writeGenerated({
          accountId,
          id: draftId,
          inputTokens: 0,
          messageId: stored?.id ?? "",
          model: "scripted",
          now: new Date(),
          organizationId: stored?.organizationId ?? "",
          outputTokens: 0,
          requestedAt: undefined,
          proposedSlots: {
            request: {
              durationMinutes: 30,
              window: {
                from: toCalendarDate(inDays(1, 0)),
                to: toCalendarDate(inDays(7, 0)),
              },
              excludedDays: [],
              attendees: [sender],
              theirTimeZone: null,
              confidence: 0.9,
            },
            slots: [
              {
                start: slotStart,
                end: new Date(slotStart.getTime() + 1_800_000),
                label: canary("slotlabel"),
              },
            ],
            taken: [],
            computedAt: new Date(),
          },
          status: {
            _tag: "Ready",
            draft: new Draft({ body: canary("draftbody"), gaps: [] }),
          },
          threadId,
        });
        const draftEdit = yield* call(`/v1/mail/drafts/${draftId}`, {
          method: "PUT",
          body: JSON.stringify({ body: canary("editedbody") }),
        });
        const hold = yield* call("/v1/scheduling/holds", {
          method: "POST",
          body: JSON.stringify({ draftId, expiry: "1d" }),
        });

        yield* (yield* ContactJobs)
          .enqueue({ _tag: "BackfillContacts", accountId })
          .pipe(Effect.orDie);
        const contacts = yield* eventually(
          call("/v1/contacts"),
          (response) =>
            Array.isArray(response.body) &&
            response.body.some(
              (row: { name?: string }) => row.name?.includes(prefix) ?? false
            ),
          30_000
        );
        const contact = contacts.body.find(
          (row: { name?: string }) => row.name?.includes(prefix) ?? false
        );
        const nickname = yield* call(`/v1/contacts/${contact?.id}`, {
          method: "PATCH",
          body: JSON.stringify({ nameOverride: canary("nickname") }),
        });

        const chat = yield* connectSlack(chatSlug);
        const channelId = chat.conversationOf(chatChannel);
        const form = new FormData();
        form.set(
          "file",
          new File([canary("chatfilebytes")], `${canary("chatfile")}.txt`, {
            type: "text/plain",
          })
        );
        form.set("title", canary("chatfiletitle"));
        const chatUpload = yield* uploadForm(
          chat.session,
          chat.workspaceId,
          form
        );
        const chatSend = yield* chat.call(
          `/v1/chat/conversations/${channelId}/messages`,
          {
            method: "POST",
            body: JSON.stringify({
              content: section(canary("chatsent")),
              fileIds: [chatUpload.body?.fileId],
            }),
          }
        );
        const chatDraft = yield* chat.call("/v1/chat/drafts", {
          method: "PUT",
          body: JSON.stringify({
            conversationId: channelId,
            threadRootId: null,
            content: section(canary("chatdraft")),
          }),
        });
        const chatPreferences = yield* chat.call("/v1/chat/preferences", {
          method: "PUT",
          body: JSON.stringify({ keywords: [canary("keyword")] }),
        });
        yield* chat.refresh(chatChannel);

        const needles = canaryNeedles(prefix);
        const dump = scanDump(yield* pgDumpData, needles);
        const verdict = classify(dump.hits, READABLE_BY_DESIGN);
        const objects = yield* bucketContents;
        const left = yield* queuedMessages;
        const recorded = yield* sent.bodies;
        const lines = yield* logs.lines;
        const leaking = (texts: readonly string[]) =>
          texts.filter((text) => formsIn(needles, text).length > 0);
        const report = {
          canary: prefix,
          tables: dump.rows.size,
          rows: [...dump.rows.values()].reduce((sum, rows) => sum + rows, 0),
          objects: objects.length,
          queues: left.queues,
          queuedLeft: left.bodies.length,
          queueSends: recorded.length,
          logLines: lines.length,
          seededRows: Object.fromEntries(
            SEEDED_TABLES.map((table) => [table, dump.rows.get(table) ?? 0])
          ),
          allowList: [...READABLE_BY_DESIGN.keys()],
          allowedHits: verdict.allowed,
          leaks: verdict.leaks,
        };
        console.log(`canary scan ${JSON.stringify(report)}`);

        expect({
          put: put.status,
          aiSettings: aiSettings.status,
          label: label.status,
          senderOverride: senderOverride.status,
          labelOverride: labelOverride.status,
          draftEdit: draftEdit.status,
          hold: hold.status,
          nickname: nickname.status,
          scheduled: scheduled.status,
          unsent: unsent.status,
          chatUpload: chatUpload.status,
          chatSend: chatSend.status,
          chatDraft: chatDraft.status,
          chatPreferences: chatPreferences.status,
        }).toEqual({
          put: 204,
          aiSettings: 200,
          label: 201,
          senderOverride: 204,
          labelOverride: 204,
          draftEdit: 204,
          hold: 200,
          nickname: 204,
          scheduled: 202,
          unsent: 201,
          chatUpload: 201,
          chatSend: 201,
          chatDraft: 200,
          chatPreferences: 200,
        });
        expect(
          SEEDED_TABLES.filter((table) => (dump.rows.get(table) ?? 0) === 0)
        ).toEqual([]);
        expect(objects.length).toBe(1);
        expect(recorded.length).toBeGreaterThan(0);
        expect(verdict.leaks).toEqual([]);
        expect(
          objects
            .filter(({ text }) => formsIn(needles, text).length > 0)
            .map(({ key }) => key)
        ).toEqual([]);
        expect(leaking(left.bodies)).toEqual([]);
        expect(leaking(recorded)).toEqual([]);
        expect(
          leaking(lines.filter((line) => !line.startsWith("canary scan ")))
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
