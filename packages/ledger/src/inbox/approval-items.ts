import { DateTime, Effect, type Option } from "effect";
import { ActorKey } from "../schema/envelope";
import { AskId } from "../schema/ids";
import type { InboxItem } from "../schema/inbox";
import { hashedId } from "../store/event-version";
import type { ViewerShape } from "../store/viewer";
import type { PendingApprovals } from "./pending-approvals";

export const makeApprovalItems = (
  feed: Option.Option<typeof PendingApprovals.Service>
) => {
  const session = (viewer: ViewerShape) =>
    feed._tag === "Some" ? viewer.sessionId : undefined;

  const read = (viewer: ViewerShape, before: number | undefined) =>
    feed._tag === "None" ||
    session(viewer) === undefined ||
    before === undefined
      ? Effect.succeed([])
      : Effect.map(
          feed.value.list({
            orgId: viewer.orgId,
            owner: viewer.principal,
            before: new Date(before),
          }),
          (rows) =>
            rows.map(({ id, blocker, createdAt, openUrl }) => ({
              blocker,
              item: {
                ask: AskId.make(
                  hashedId("ask", "workspace-approval", viewer.orgId, id)
                ),
                kind: "decide",
                reason: "approval",
                stage: "needsYou",
                shownAs: "decide",
                title: "Workspace approval",
                asker: {
                  actor: ActorKey.make("avazal:service:workspace"),
                  name: "Workspace",
                },
                place: { source: "generic", name: "Workspace" },
                lastAskedAt: DateTime.unsafeMake(createdAt),
                openUrl,
                unread: false,
              } satisfies InboxItem,
            }))
        );

  return { read, session };
};
