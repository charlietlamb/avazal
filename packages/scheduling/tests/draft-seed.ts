import { connectAccount } from "@avazal/calendar/testing/calendar-harness";
import { insertCalendars } from "@avazal/contacts/testing/sealed-seed";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailDraft,
  mailMessage,
  mailThread,
} from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import {
  MailMessages,
  MailThreads,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import { Draft, type ProposedSlot } from "@avazal/schema/mail/ai";
import { scopesFor } from "@avazal/schema/providers/capability";
import { eq } from "drizzle-orm";
import { Effect, TestClock } from "effect";

export const MEETING_SUBJECT = "Intro call";

const seedSlotsDraft = ({
  accountId,
  at,
  slots,
  slug,
  toAddress,
}: {
  readonly accountId: string;
  readonly at: Date;
  readonly slots: readonly ProposedSlot[];
  readonly slug: string;
  readonly toAddress: string;
}) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const [account] = yield* Effect.promise(() =>
      db
        .select({ organizationId: mailAccount.organizationId })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId))
    );
    const organizationId = account?.organizationId ?? "";
    const threadId = `mthr_${slug}`;
    const messageId = `mmsg_${slug}`;
    const draftId = `mdrf_${slug}`;
    const threads = yield* sealed.seal(MailThreads, [
      {
        id: threadId,
        organizationId,
        accountId,
        providerThreadId: slug,
        subject: MEETING_SUBJECT,
        snippet: "",
        lastMessageAt: at,
      },
    ]);
    const messages = yield* sealed.seal(MailMessages, [
      {
        id: messageId,
        organizationId,
        accountId,
        threadId,
        providerMessageId: slug,
        fromAddress: "maya@fund.example",
        toAddress,
        ccAddress: "",
        headers: {},
        subject: MEETING_SUBJECT,
        snippet: "",
        autoSubmitted: false,
        internalDate: at,
        syncedAt: at,
      },
    ]);
    const day = (date: Date) =>
      CalendarDate.make(date.toISOString().slice(0, 10));
    const drafts = yield* sealed.seal(MailDrafts, [
      {
        id: draftId,
        organizationId,
        accountId,
        threadId,
        messageId,
        status: {
          _tag: "Ready" as const,
          draft: new Draft({ body: "Does one of these work?", gaps: [] }),
        },
        statusTag: "Ready",
        attachments: [],
        proposedSlots: {
          request: {
            durationMinutes: 30,
            window: {
              from: day(slots[0]?.start ?? at),
              to: day(slots.at(-1)?.end ?? at),
            },
            excludedDays: [],
            attendees: [],
            theirTimeZone: null,
            confidence: 0.9,
          },
          slots,
          taken: [],
          computedAt: at,
        },
        model: "test",
        generatedAt: at,
        createdAt: at,
        updatedAt: at,
      },
    ]);
    yield* Effect.promise(async () => {
      await db.insert(mailThread).values(threads);
      await db.insert(mailMessage).values(messages);
      await db.insert(mailDraft).values(drafts);
    });
    return draftId;
  });

export const seedCalendarDraft = (
  slug: string,
  now: number,
  slots: readonly ProposedSlot[]
) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(now);
    const { accountId, organizationId, userId } = yield* connectAccount(slug);
    const calendarId = (yield* GmailFake).emailAddress;
    const db = yield* Database;
    const at = new Date(now);
    yield* Effect.promise(() =>
      db
        .update(mailAccount)
        .set({ scope: scopesFor(["calendar"]).join(" ") })
        .where(eq(mailAccount.id, accountId))
    );
    yield* insertCalendars([
      {
        id: `ccal_${slug}`,
        organizationId,
        accountId,
        googleId: calendarId,
        summary: "Primary",
        primary: true,
        timeZone: "UTC",
        updatedAt: at,
      },
    ]);
    const draftId = yield* seedSlotsDraft({
      accountId,
      at,
      slots,
      slug,
      toAddress: calendarId,
    });
    return { accountId, calendarId, draftId, userId, organizationId };
  });
