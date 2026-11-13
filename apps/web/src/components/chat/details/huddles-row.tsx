import type { Conversation } from "@avazal/schema/chat/chat";
import { ReadChannelPrefs } from "@avazal/schema/desktop/slack/slack-channel-requests";
import { List } from "@avazal/ui/components/list/list";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { slackQuery } from "@/chat/channels/slack-query";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";

const ON = "Members can start and join huddles in this channel";
const OFF = "Huddles are turned off in this channel";

function HuddlesLine({
  conversation,
  session,
}: {
  readonly conversation: Conversation;
  readonly session: SlackSession;
}) {
  const prefs = useQuery(
    slackQuery(
      session,
      new ReadChannelPrefs({
        workspaceId: session.workspaceId,
        conversationId: conversation.externalId,
      })
    )
  );
  return (
    <List.Description>
      {prefs.data?.canHuddle === false ? OFF : ON}
    </List.Description>
  );
}

export function HuddlesRow({
  change,
  conversation,
  session,
}: {
  readonly change: ReactNode;
  readonly conversation: Conversation;
  readonly session: SlackSession | null;
}) {
  return (
    <List.Row>
      <List.Content>
        <List.Title>Huddles</List.Title>
        {session === null ? (
          <List.Description>{ON}</List.Description>
        ) : (
          <HuddlesLine conversation={conversation} session={session} />
        )}
      </List.Content>
      {change}
    </List.Row>
  );
}
