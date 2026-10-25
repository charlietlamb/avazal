import { connectAccount } from "@avazal/calendar/calendar-harness";
import { Keyring } from "@avazal/crypto/keyring";
import { mailScope } from "@avazal/crypto/scope";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  mailAccount,
  mailDraft,
  mailMessage,
  mailThread,
} from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import {
  messageRowId,
  sealMessage,
  threadCells,
  threadRowId,
} from "@avazal/mail/sealed-rows";
import { CalendarDate } from "@avazal/schema/calendar";
import { scopesFor } from "@avazal/schema/deliverability";
import type { ProposedSlot } from "@avazal/schema/mail-ai";
import { ProposedSlots } from "@avazal/schema/meeting";
import { eq } from "drizzle-orm";
import { Effect, Schema, TestClock } from "effect";

export const HOLD_SUBJECT = "Intro call";

const encodeProposed = Schema.encodeSync(ProposedSlots);

export const seedHoldDraft = ({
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
    const keys = yield* (yield* Keyring).forScope(mailScope(accountId));
    return yield* Effect.promise(async () => {
      const [account] = await db
        .select({ organizationId: mailAccount.organizationId })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId));
      const organizationId = account?.organizationId ?? "";
      const threadId = `mthr_${slug}`;
      const messageId = `mmsg_${slug}`;
      const draftId = `mdrf_${slug}`;
      await db.insert(mailThread).values({
        id: threadId,
        organizationId,
        accountId,
        providerThreadId: slug,
        ...threadCells.seal(
          keys,
          threadRowId({ accountId, providerThreadId: slug }),
          { subject: HOLD_SUBJECT, snippet: "" }
        ),
        lastMessageAt: at,
      });
      await db.insert(mailMessage).values({
        id: messageId,
        organizationId,
        accountId,
        threadId,
        providerMessageId: slug,
        ...sealMessage(
          keys,
          messageRowId({ accountId, providerMessageId: slug }),
          {
            fromAddress: "maya@fund.example",
            toAddress,
            ccAddress: "",
            headers: {},
            subject: HOLD_SUBJECT,
            snippet: "",
          }
        ),
        internalDate: at,
        syncedAt: at,
      });
      const day = (date: Date) =>
        CalendarDate.make(date.toISOString().slice(0, 10));
      await db.insert(mailDraft).values({
        id: draftId,
        organizationId,
        accountId,
        threadId,
        messageId,
        status: { _tag: "Ready" },
        statusTag: "Ready",
        proposedSlots: encodeProposed({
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
        }),
        model: "test",
        createdAt: at,
        updatedAt: at,
      });
      return draftId;
    });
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
    yield* Effect.promise(async () => {
      await db
        .update(mailAccount)
        .set({ scope: scopesFor(["calendar"]).join(" ") })
        .where(eq(mailAccount.id, accountId));
      await db.insert(calendarCalendar).values({
        id: `ccal_${slug}`,
        organizationId,
        accountId,
        googleId: calendarId,
        summary: "Primary",
        primary: true,
        timeZone: "UTC",
        updatedAt: at,
      });
    });
    const draftId = yield* seedHoldDraft({
      accountId,
      at,
      slots,
      slug,
      toAddress: calendarId,
    });
    return { accountId, calendarId, draftId, userId };
  });
