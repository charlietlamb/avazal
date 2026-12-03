import type { ReadAllResponse } from "@avazal/schema/chat/api/realtime";
import { MarkThreadRead } from "@avazal/schema/desktop/slack/slack-personal-requests";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { askSlack } from "@/lib/desktop/ask-slack";

export const mirrorThreadRead = (
  session: SlackSession,
  target: ReadAllResponse["threads"][number]
) =>
  askSlack(
    session.call,
    new MarkThreadRead({ workspaceId: session.workspaceId, ...target })
  ).catch(() => undefined);
