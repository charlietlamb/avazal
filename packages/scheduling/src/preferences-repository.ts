import type { Database } from "@avazal/db/client";
import { schedulingPreferences, user } from "@avazal/db/schema";
import type { SchedulingPreferences } from "@avazal/schema/scheduling";
import { eq, sql } from "drizzle-orm";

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

export const readStoredPreferences = (db: Db, userId: string) =>
  db
    .select({ preferences: columns, signInTimeZone: user.timeZone })
    .from(user)
    .leftJoin(schedulingPreferences, eq(schedulingPreferences.userId, user.id))
    .where(eq(user.id, userId))
    .then(([row]) => row);

export const timeZonesQuery = (db: Db) =>
  db
    .select({
      saved: schedulingPreferences.timeZone,
      signedIn: user.timeZone,
    })
    .from(user)
    .leftJoin(schedulingPreferences, eq(schedulingPreferences.userId, user.id))
    .where(eq(user.id, sql.placeholder("userId")))
    .prepare("scheduling_time_zones");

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

export const writeSignInTimeZone = (db: Db, userId: string, timeZone: string) =>
  db.update(user).set({ timeZone }).where(eq(user.id, userId));
