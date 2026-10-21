import type { Database } from "@avazal/db/client";
import { schedulingPreferences, user } from "@avazal/db/schema";
import type { SchedulingPreferences } from "@avazal/schema/scheduling";
import { eq } from "drizzle-orm";

type Db = typeof Database.Service;

const columns = {
  timeZone: schedulingPreferences.timeZone,
  workingHours: schedulingPreferences.workingHours,
  focusBlocks: schedulingPreferences.focusBlocks,
  meetingMinutes: schedulingPreferences.meetingMinutes,
  bufferMinutes: schedulingPreferences.bufferMinutes,
  minimumNoticeMinutes: schedulingPreferences.minimumNoticeMinutes,
  holds: schedulingPreferences.holds,
};

export const readPreferences = (db: Db, userId: string) =>
  db
    .select(columns)
    .from(schedulingPreferences)
    .where(eq(schedulingPreferences.userId, userId))
    .then(([row]) => row);

export const writePreferences = (
  db: Db,
  userId: string,
  preferences: SchedulingPreferences,
  now: Date
) =>
  db
    .insert(schedulingPreferences)
    .values({ userId, ...preferences, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: schedulingPreferences.userId,
      set: { ...preferences, updatedAt: now },
    });

export const readSignInTimeZone = (db: Db, userId: string) =>
  db
    .select({ timeZone: user.timeZone })
    .from(user)
    .where(eq(user.id, userId))
    .then(([row]) => row?.timeZone ?? null);

export const writeSignInTimeZone = (db: Db, userId: string, timeZone: string) =>
  db.update(user).set({ timeZone }).where(eq(user.id, userId));
