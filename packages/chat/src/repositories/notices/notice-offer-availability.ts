import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { exists } from "drizzle-orm";
import { Effect } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import type { Db, Tx } from "../db/tx";
import { availableTodoWorkspaces, todoWorkspaceId } from "./notice-offer-dnd";
import { availableMessages, messageRef } from "./notice-offer-messages";

export const availableNoticeOffer = (
  db: Db | Tx,
  session: Session,
  { id, reason }: Pick<Notice, "id" | "reason">,
  now: Date
) => {
  if (reason === "todo") {
    const workspace = todoWorkspaceId(id);
    return exists(
      availableTodoWorkspaces(
        db,
        session,
        workspace === undefined ? [] : [workspace],
        now
      )
    );
  }
  const ref = messageRef(id);
  return ref === null
    ? undefined
    : exists(availableMessages(db, session, [ref], now));
};

export const availableNoticeOffers = (
  db: Db | Tx,
  session: Session,
  notices: readonly Notice[],
  now: Date
) => {
  const refs = notices.flatMap(({ id }) => {
    const ref = messageRef(id);
    return ref === null ? [] : [ref];
  });
  const workspaces = new Set(
    notices.flatMap(({ id, reason }) =>
      reason === "todo" ? (todoWorkspaceId(id) ?? []) : []
    )
  );
  if (refs.length === 0 && workspaces.size === 0) {
    return Effect.succeed(notices.filter(({ reason }) => reason !== "todo"));
  }
  return Effect.gen(function* () {
    const [rows, todoRows] = yield* Effect.all(
      [
        refs.length === 0
          ? Effect.succeed([])
          : Effect.promise(() => availableMessages(db, session, refs, now)),
        workspaces.size === 0
          ? Effect.succeed([])
          : Effect.promise(() =>
              availableTodoWorkspaces(db, session, [...workspaces], now)
            ),
      ],
      { concurrency: "unbounded" }
    );
    const available = new Set(
      rows.map((row) => messageKey(row.conversationId, row.messageId))
    );
    const availableWorkspaces = new Set(todoRows.map(({ id }) => id));
    return notices.filter(({ id, reason }) => {
      if (reason === "todo") {
        const workspace = todoWorkspaceId(id);
        return workspace !== undefined && availableWorkspaces.has(workspace);
      }
      return messageRef(id) === null || available.has(id);
    });
  }).pipe(Effect.withSpan("Notices.availableOffers"));
};
