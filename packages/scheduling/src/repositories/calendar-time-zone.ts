import type { Database } from "@avazal/db/client";
import { calendarCalendar, mailAccount } from "@avazal/db/schema";
import { and, asc, eq } from "drizzle-orm";

type Db = typeof Database.Service;

export const readPrimaryTimeZone = (db: Db, userId: string) =>
  db
    .select({ timeZone: calendarCalendar.timeZone })
    .from(calendarCalendar)
    .innerJoin(mailAccount, eq(mailAccount.id, calendarCalendar.accountId))
    .where(
      and(eq(mailAccount.userId, userId), eq(calendarCalendar.primary, true))
    )
    .orderBy(asc(mailAccount.createdAt))
    .limit(1)
    .then(([row]) => row?.timeZone);
