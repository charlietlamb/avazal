import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailMessage, mailThread } from "@avazal/db/schema";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import { ComposeDraftId, Draft, DraftId } from "@avazal/schema/mail/ai";
import { AttachmentKey } from "@avazal/schema/mail/content/attachment";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { AiStore } from "../../src/repositories/ai-store";
import { ComposeStore } from "../../src/repositories/compose/compose-store";
import { DraftStore } from "../../src/repositories/drafts/draft-store";
import { LabelStore } from "../../src/repositories/labels/label-store";
import { LabelHarness } from "../labels/label-harness";
import { deliver, seedAccount } from "../mail-seed";

const CANARY = "okapicanary";
const canary = (part: string) => `${CANARY}${part}`;
const SENDER = `${canary("-sender")}@fund.example`;
const NOW = new Date("2026-10-21T12:00:00.000Z");

const TABLES = [
  "member_settings",
  "smart_labels",
  "sender_overrides",
  "smart_label_overrides",
  "mail_drafts",
  "mail_compose_drafts",
];

const leaks = Effect.gen(function* () {
  const db = yield* Database;
  const hex = Buffer.from(CANARY).toString("hex");
  const rows = yield* Effect.forEach(TABLES, (table) =>
    Effect.promise(() =>
      db.execute<{ row: string }>(
        sql.raw(`SELECT '${table}' || ': ' || t::text AS row FROM ${table} t`)
      )
    )
  );
  return rows
    .flatMap((result) => result.rows.map((row) => row.row))
    .filter((row) => row.includes(CANARY) || row.includes(hex));
});

const SLOT = {
  start: new Date("2026-10-22T10:00:00.000Z"),
  end: new Date("2026-10-22T10:30:00.000Z"),
  label: canary("slot"),
};

const REQUEST = {
  durationMinutes: 30,
  window: {
    from: CalendarDate.make("2026-10-22"),
    to: CalendarDate.make("2026-10-23"),
  },
  excludedDays: [],
  attendees: [SENDER],
  theirTimeZone: null,
  confidence: 0.9,
};

it.live(LabelHarness, 60_000)("ai rows at rest", (it) => {
  it.effect(
    "settings, labels, overrides and drafts hold no plaintext and read back",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const seeded = yield* seedAccount("ai-rest");
        const owner: Session = {
          organizationId: seeded.organizationId,
          userId: seeded.userId,
        };
        const accountId = toMailAccountId(seeded.accountId);
        yield* deliver(accountId, {
          id: "rest-in",
          threadId: "rest-thread",
          from: `Ina <${SENDER}>`,
          subject: "Catch up",
          text: "Coffee next week?",
        });
        const [thread] = yield* Effect.promise(() =>
          db
            .select({ id: mailThread.id, messageId: mailMessage.id })
            .from(mailThread)
            .innerJoin(mailMessage, eq(mailMessage.threadId, mailThread.id))
            .where(eq(mailThread.providerThreadId, "rest-thread"))
        );
        const threadId = thread?.id ?? "";
        const messageId = thread?.messageId ?? "";

        const drafts = yield* DraftStore;
        yield* drafts.writeSettings(
          owner,
          { draftsEnabled: true, instructions: canary("instructions") },
          NOW
        );
        const labels = yield* LabelStore;
        const created = yield* labels.create(owner, {
          name: canary("label"),
          description: canary("labeldescription"),
          color: "blue",
        });
        const labelId = created._tag === "Saved" ? created.label.id : null;
        if (labelId === null) {
          return yield* Effect.dieMessage("label not saved");
        }
        yield* labels.writeSenderLabel({
          accountId,
          labelId,
          organizationId: owner.organizationId,
          senderEmail: SENDER,
          mode: "always",
          now: NOW,
        });
        const store = yield* AiStore;
        yield* store.writeOverride({
          organizationId: owner.organizationId,
          accountId,
          senderEmail: SENDER,
          action: { _tag: "SkipInbox" },
          now: NOW,
        });
        const draftId = DraftId.make("mdrf_rest");
        yield* drafts.writeGenerated({
          id: draftId,
          accountId,
          organizationId: owner.organizationId,
          threadId,
          messageId,
          model: "test",
          now: NOW,
          requestedAt: undefined,
          status: {
            _tag: "Ready",
            draft: new Draft({ body: canary("draftbody"), gaps: [] }),
          },
          proposedSlots: {
            request: REQUEST,
            slots: [SLOT],
            taken: [],
            computedAt: NOW,
          },
        });
        const ref = {
          id: draftId,
          accountId,
          organizationId: owner.organizationId,
          threadId,
        };
        yield* drafts.saveEdit(
          ref,
          {
            body: canary("editedbody"),
            attachments: [
              {
                key: Schema.decodeSync(AttachmentKey)(
                  `org/${owner.organizationId}/att_rest`
                ),
                filename: canary("file.pdf"),
                contentType: "application/pdf",
                size: 10,
              },
            ],
          },
          NOW
        );
        yield* drafts.writeAcceptance({
          draft: ref,
          now: NOW,
          acceptance: {
            messageId,
            by: canary("acceptedby"),
            slot: SLOT,
            attendees: [SENDER],
            conflict: false,
            request: REQUEST,
          },
        });
        const compose = yield* ComposeStore;
        const composeId = ComposeDraftId.make("mcmp_rest");
        yield* compose.insert(owner, {
          id: composeId,
          accountId,
          now: NOW,
          fields: {
            from: null,
            to: [{ email: EmailAddress.make(SENDER), name: canary("toname") }],
            cc: [],
            bcc: [
              { email: EmailAddress.make(`${canary("-bcc")}@fund.example`) },
            ],
            subject: canary("subject"),
            body: canary("composebody"),
            attachments: [],
          },
        });

        expect(yield* leaks).toEqual([]);

        const stored = yield* drafts.owned(owner.userId, draftId);
        const found = yield* compose.find(owner, composeId);
        expect({
          settings: (yield* drafts.settings(owner)).instructions,
          labels: (yield* labels.list(owner))
            .filter((label) => label.id === labelId)
            .map(({ name, description }) => ({ name, description })),
          labelOverrides: [
            ...(yield* labels.senderOverrides(
              accountId,
              SENDER.toUpperCase()
            )).values(),
          ],
          override: yield* store.override(accountId, ` ${SENDER} `),
          draft: {
            body:
              stored?.status._tag === "Ready" ? stored.status.draft.body : null,
            editedBody: stored?.editedBody,
            files: stored?.attachments.map((file) => file.filename),
            slots: stored?.proposedSlots?.slots.map((slot) => slot.label),
            acceptedBy: stored?.acceptance?.by,
          },
          compose: {
            subject: found?.subject,
            body: found?.body,
            to: found?.to.map((recipient) => recipient.name),
            bcc: found?.bcc.map((recipient) => String(recipient.email)),
          },
        }).toEqual({
          settings: canary("instructions"),
          labels: [
            { name: canary("label"), description: canary("labeldescription") },
          ],
          labelOverrides: ["always"],
          override: { _tag: "SkipInbox" },
          draft: {
            body: canary("draftbody"),
            editedBody: canary("editedbody"),
            files: [canary("file.pdf")],
            slots: [canary("slot")],
            acceptedBy: canary("acceptedby"),
          },
          compose: {
            subject: canary("subject"),
            body: canary("composebody"),
            to: [canary("toname")],
            bcc: [`${canary("-bcc")}@fund.example`],
          },
        });
      })
  );
});
