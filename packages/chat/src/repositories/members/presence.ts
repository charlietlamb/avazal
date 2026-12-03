import { chatMember, chatPresence } from "@avazal/db/schema";
import { type Presence, PresenceState } from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  type ExternalId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import { and, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { Option, Schema } from "effect";
import { dndActiveUntil } from "../../domain/members/dnd-window";
import {
  AVAZAL_FRESH_MS,
  mergePresence,
} from "../../domain/members/presence-merge";
import {
  CHAT_REALTIME_CHANNEL,
  RealtimeNotice,
  type RealtimeSignal,
} from "../../domain/realtime";
import type { Db, Tx } from "../db/tx";

export const WATCH_MS = 2 * 60_000;
const POLL_EVERY_MS = 60_000;

export interface PresenceScope {
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

type PresenceRow = typeof chatPresence.$inferSelect;

const toPresenceState = Schema.decodeUnknownOption(PresenceState);
const encodeNotice = Schema.encodeSync(RealtimeNotice);

const before = (now: Date, millis: number) => new Date(now.getTime() - millis);

export const presenceFromRow = (row: PresenceRow, now: Date): Presence =>
  mergePresence(
    toExternalId(row.memberExternalId),
    {
      avazalSeenAt: row.avazalSeenAt,
      providerState: Option.getOrNull(toPresenceState(row.providerState)),
      providerCheckedAt: row.providerCheckedAt,
      inCall: row.inCall,
      dndUntil: dndActiveUntil(row, now),
    },
    now
  );

export const readPresences = async (
  db: Db | Tx,
  workspaceId: ChatWorkspaceId,
  memberIds: readonly string[],
  now: Date
): Promise<readonly Presence[]> => {
  if (memberIds.length === 0) {
    return [];
  }
  const rows = await db
    .select()
    .from(chatPresence)
    .where(
      and(
        eq(chatPresence.workspaceId, workspaceId),
        inArray(chatPresence.memberExternalId, [...memberIds])
      )
    );
  return rows.map((row) => presenceFromRow(row, now));
};

export const notifyRealtime = async (
  db: Db | Tx,
  organizationId: string,
  signal: RealtimeSignal
) => {
  await db.execute(
    sql`SELECT pg_notify(${CHAT_REALTIME_CHANNEL}, ${encodeNotice({
      organizationId,
      signal,
    })})`
  );
};

export const notifyPresence = async (
  db: Db | Tx,
  scope: PresenceScope,
  memberIds: readonly string[],
  now: Date
) => {
  const presences = await readPresences(db, scope.workspaceId, memberIds, now);
  if (presences.length > 0) {
    await notifyRealtime(db, scope.organizationId, {
      _tag: "Presence",
      workspaceId: scope.workspaceId,
      presences,
    });
  }
};

export const markSeen = async (
  db: Db,
  scope: PresenceScope,
  memberId: string,
  now: Date
): Promise<boolean> => {
  const [prior] = await db
    .select({ seenAt: chatPresence.avazalSeenAt })
    .from(chatPresence)
    .where(
      and(
        eq(chatPresence.workspaceId, scope.workspaceId),
        eq(chatPresence.memberExternalId, memberId)
      )
    );
  await db
    .insert(chatPresence)
    .values({ ...scope, memberExternalId: memberId, avazalSeenAt: now })
    .onConflictDoUpdate({
      target: [chatPresence.workspaceId, chatPresence.memberExternalId],
      set: { avazalSeenAt: now },
    });
  const seenAt = prior?.seenAt ?? null;
  return seenAt === null || seenAt < before(now, AVAZAL_FRESH_MS);
};

export const knownPeople = async (
  db: Db,
  workspaceId: ChatWorkspaceId,
  memberIds: readonly string[]
): Promise<readonly string[]> => {
  if (memberIds.length === 0) {
    return [];
  }
  const rows = await db
    .select({ id: chatMember.externalId })
    .from(chatMember)
    .where(
      and(
        eq(chatMember.workspaceId, workspaceId),
        inArray(chatMember.externalId, [...memberIds]),
        eq(chatMember.kind, "person"),
        eq(chatMember.isDeleted, false)
      )
    );
  return rows.map((row) => row.id);
};

export const watchMembers = async (
  db: Db,
  scope: PresenceScope,
  memberIds: readonly string[],
  now: Date
) => {
  if (memberIds.length === 0) {
    return;
  }
  const until = new Date(now.getTime() + WATCH_MS);
  await db
    .insert(chatPresence)
    .values(
      memberIds.map((memberExternalId) => ({
        ...scope,
        memberExternalId,
        watchUntil: until,
      }))
    )
    .onConflictDoUpdate({
      target: [chatPresence.workspaceId, chatPresence.memberExternalId],
      set: { watchUntil: until },
    });
};

const duePresence = (workspaceId: ChatWorkspaceId, now: Date) =>
  and(
    eq(chatPresence.workspaceId, workspaceId),
    gt(chatPresence.watchUntil, now),
    or(
      isNull(chatPresence.avazalSeenAt),
      lt(chatPresence.avazalSeenAt, before(now, AVAZAL_FRESH_MS))
    ),
    or(
      isNull(chatPresence.providerCheckedAt),
      lt(chatPresence.providerCheckedAt, before(now, POLL_EVERY_MS))
    )
  );

export const dueForPoll = async (
  db: Db,
  workspaceId: ChatWorkspaceId,
  now: Date,
  limit: number
): Promise<readonly ExternalId[]> => {
  const rows = await db
    .select({ id: chatPresence.memberExternalId })
    .from(chatPresence)
    .where(duePresence(workspaceId, now))
    .orderBy(sql`${chatPresence.providerCheckedAt} asc nulls first`)
    .limit(limit);
  return rows.map((row) => toExternalId(row.id));
};

export const anyDue = async (
  db: Db,
  workspaceId: ChatWorkspaceId,
  memberIds: readonly string[],
  now: Date
): Promise<boolean> => {
  if (memberIds.length === 0) {
    return false;
  }
  const [row] = await db
    .select({ id: chatPresence.memberExternalId })
    .from(chatPresence)
    .where(
      and(
        duePresence(workspaceId, now),
        inArray(chatPresence.memberExternalId, [...memberIds])
      )
    )
    .limit(1);
  return row !== undefined;
};
