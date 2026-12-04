import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { useQuery } from "@tanstack/react-query";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { useSlackWorkspace } from "@/components/settings/slack/use-slack-workspace";

export function SlackDefaultsRow() {
  const slack = useSlackWorkspace();
  const sidebar = useQuery(sidebarQuery(slack?.id ?? null));
  if (sidebar.data === undefined || sidebar.data.slackNotifications) {
    return null;
  }
  return (
    <SettingsFrame.Card>
      <List.Row>
        <List.Content>
          <List.Title>Using Avazal defaults</List.Title>
          <List.Description>
            Your Slack notification settings, channel levels, keywords and muted
            channels apply once the Avazal desktop app syncs them from Slack.
          </List.Description>
        </List.Content>
      </List.Row>
    </SettingsFrame.Card>
  );
}
