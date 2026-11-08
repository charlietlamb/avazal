import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import type { MeetingRequest } from "@avazal/schema/calendar/meeting";
import { TimeZone } from "@avazal/schema/calendar/scheduling";
import { scopesFor } from "@avazal/schema/mail/sending/deliverability";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import type { SeededThread } from "../drafts/draft-seed";

const DAY = 86_400_000;

const nextMonday = () => {
  const now = new Date();
  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  return midnight + ((8 - now.getUTCDay()) % 7 || 7) * DAY;
};

const isoDate = (millis: number) =>
  CalendarDate.make(new Date(millis).toISOString().slice(0, 10));

export const meetingRequest = (): MeetingRequest => ({
  durationMinutes: 30,
  window: {
    from: isoDate(nextMonday()),
    to: isoDate(nextMonday() + 4 * DAY),
  },
  excludedDays: ["tuesday"],
  attendees: [],
  theirTimeZone: TimeZone.make("America/New_York"),
  confidence: 0.9,
});

export const grantCalendar = (seeded: SeededThread) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const mine = eq(mailAccount.id, seeded.accountId);
      const [row] = await db
        .select({ scope: mailAccount.scope })
        .from(mailAccount)
        .where(mine);
      const scope = [row?.scope, ...scopesFor(["calendar"])]
        .filter(Boolean)
        .join(" ");
      await db.update(mailAccount).set({ scope }).where(mine);
    })
  );
