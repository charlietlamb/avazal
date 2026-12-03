import { chatAccount, chatPresence } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { and, eq, gt, inArray, lte, notExists, or } from "drizzle-orm";
import type { Db, Tx } from "../db/tx";
import { ownedBy } from "../db/viewer";

export const outsideDnd = (db: Db | Tx, now: Date) =>
  notExists(
    db
      .select({ member: chatPresence.memberExternalId })
      .from(chatPresence)
      .where(
        and(
          eq(chatPresence.workspaceId, chatAccount.workspaceId),
          eq(chatPresence.memberExternalId, chatAccount.memberExternalId),
          or(
            gt(chatPresence.dndUntil, now),
            and(
              lte(chatPresence.dndScheduleStart, now),
              gt(chatPresence.dndScheduleEnd, now)
            )
          )
        )
      )
  );

const TODO_NOTICE = /^todo:(.+):\d+$/u;

export const todoWorkspaceId = (noticeId: string) =>
  TODO_NOTICE.exec(noticeId)?.[1];

export const availableTodoWorkspaces = (
  db: Db | Tx,
  session: Session,
  ids: readonly string[],
  now: Date
) =>
  db
    .select({ id: chatAccount.workspaceId })
    .from(chatAccount)
    .where(
      and(
        ownedBy(session),
        inArray(chatAccount.workspaceId, [...ids]),
        outsideDnd(db, now)
      )
    );
