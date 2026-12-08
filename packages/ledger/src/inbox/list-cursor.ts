import { Clock, Effect } from "effect";
import type { InboxQuery } from "../schema/inbox-list";
import { filterOf, type makeCursors, type Resume } from "../store/cursor";
import type { ViewerShape } from "../store/viewer";

export const inboxCursor = (
  cursors: ReturnType<typeof makeCursors>,
  viewer: ViewerShape,
  query: InboxQuery,
  sessionId: string | undefined
) => {
  const publicFilter = filterOf(query);
  const privateFilter =
    sessionId === undefined
      ? undefined
      : filterOf({ ...query, approvalSession: sessionId });

  const open = (cursor: string) =>
    privateFilter === undefined
      ? cursors.open(cursor, viewer, publicFilter)
      : cursors
          .open(cursor, viewer, privateFilter)
          .pipe(
            Effect.catchTag("CursorRejected", () =>
              cursors.open(cursor, viewer, publicFilter)
            )
          );

  return {
    open,
    start:
      privateFilter === undefined
        ? Effect.succeed({})
        : Effect.map(Clock.currentTimeMillis, (approvalBefore) => ({
            approvalBefore,
          })),
    sign: (resume: Resume) =>
      cursors.sign(
        viewer,
        resume.approvalBefore === undefined
          ? publicFilter
          : (privateFilter ?? publicFilter),
        resume
      ),
  };
};
