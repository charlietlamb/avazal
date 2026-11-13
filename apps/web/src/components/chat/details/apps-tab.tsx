import type { Conversation } from "@avazal/schema/chat/chat";
import { ReadChannelApps } from "@avazal/schema/desktop/slack/slack-channel-requests";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { RobotIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { slackQuery } from "@/chat/channels/slack-query";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { ChannelAppRow } from "@/components/chat/details/channel-app-row";
import { SlackDetailsList } from "@/components/chat/details/slack-details-list";

export function AppsTab({
  conversation,
  session,
}: {
  readonly conversation: Conversation;
  readonly session: SlackSession;
}) {
  const apps = useQuery(
    slackQuery(
      session,
      new ReadChannelApps({
        workspaceId: session.workspaceId,
        conversationId: conversation.externalId,
      })
    )
  );
  return (
    <SlackDetailsList
      empty={
        <List.Empty>
          <EmptyState.Icon>
            <RobotIcon aria-hidden="true" />
          </EmptyState.Icon>
          <EmptyState.Content>
            <EmptyState.Title>No agents or apps yet</EmptyState.Title>
            <EmptyState.Description>
              Apps added to this channel show up here.
            </EmptyState.Description>
          </EmptyState.Content>
        </List.Empty>
      }
      failed="Couldn't load agents and apps"
      label="agents and apps"
      query={apps}
    >
      {(app, index) => <ChannelAppRow app={app} key={app?.id ?? index} />}
    </SlackDetailsList>
  );
}
