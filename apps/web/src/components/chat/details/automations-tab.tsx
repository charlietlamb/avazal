import type { Conversation } from "@avazal/schema/chat/chat";
import { ReadChannelAutomations } from "@avazal/schema/desktop/slack/slack-channel-requests";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { LightningIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { slackQuery } from "@/chat/channels/slack-query";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { AutomationRow } from "@/components/chat/details/automation-row";
import { SlackDetailsList } from "@/components/chat/details/slack-details-list";

export function AutomationsTab({
  conversation,
  session,
}: {
  readonly conversation: Conversation;
  readonly session: SlackSession;
}) {
  const automations = useQuery(
    slackQuery(
      session,
      new ReadChannelAutomations({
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
            <LightningIcon aria-hidden="true" />
          </EmptyState.Icon>
          <EmptyState.Content>
            <EmptyState.Title>No automations yet</EmptyState.Title>
            <EmptyState.Description>
              Workflows that run from this channel show up here.
            </EmptyState.Description>
          </EmptyState.Content>
        </List.Empty>
      }
      failed="Couldn't load automations"
      label="automations"
      query={automations}
    >
      {(automation, index) => (
        <AutomationRow automation={automation} key={automation?.id ?? index} />
      )}
    </SlackDetailsList>
  );
}
