import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { RobotIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { matchesMember } from "@/chat/channels/channel-admin";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { agentMembersQuery } from "@/chat/channels/slack-query";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { isAddableApp } from "@/chat/workspace/app-profile";
import {
  DetailsAddRow,
  DetailsSearch,
} from "@/components/chat/details/details-member-controls";
import { MemberRow } from "@/components/chat/details/member-row";

/* Slack only tells the desktop session which bots it shows as agents, so the web leaves the tag off. */
const tagOf = (agents: ReadonlySet<string> | null, member: Member) => {
  if (agents === null) {
    return;
  }
  return agents.has(member.externalId) ? "Agent" : "App";
};

export function AppsTab({
  conversation,
  session,
}: {
  readonly conversation: Conversation;
  readonly session: SlackSession | null;
}) {
  const backend = useDirectoryBackend();
  const [query, setQuery] = useState("");
  const members = useQuery(
    conversationMembersQuery(backend, conversation.workspaceId, conversation.id)
  );
  const agentIds = useQuery(agentMembersQuery(session));
  const agents =
    agentIds.data === undefined ? null : new Set<string>(agentIds.data);
  const apps = (members.data?.members ?? []).filter(isAddableApp);
  const shown = apps.filter((member) => matchesMember(member, query));
  const editable = !conversation.archived;
  return (
    <div className="flex flex-col gap-1 pt-4 pb-3">
      <DetailsSearch
        label="Find agents and apps"
        onChange={setQuery}
        value={query}
      />
      <List aria-label="Agents and apps">
        {editable ? (
          <DetailsAddRow
            label="Add agents and apps"
            onAdd={() =>
              openChannelDialog({
                kind: "invite",
                conversation,
                audience: "apps",
              })
            }
          />
        ) : null}
        {shown.map((member) => (
          <MemberRow
            isMe={false}
            key={member.externalId}
            member={member}
            onRemove={
              editable
                ? () =>
                    openChannelDialog({ kind: "kick", conversation, member })
                : null
            }
            org={null}
            tag={tagOf(agents, member)}
          />
        ))}
        {members.isSuccess && apps.length === 0 ? (
          <List.Empty>
            <EmptyState.Icon>
              <RobotIcon aria-hidden="true" />
            </EmptyState.Icon>
            <EmptyState.Content>
              <EmptyState.Title>No agents or apps yet</EmptyState.Title>
              <EmptyState.Description>
                Add one to let it read and reply in this channel.
              </EmptyState.Description>
            </EmptyState.Content>
          </List.Empty>
        ) : null}
      </List>
    </div>
  );
}
