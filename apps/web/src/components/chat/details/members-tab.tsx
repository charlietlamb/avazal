import type { Conversation } from "@avazal/schema/chat/chat";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { useQuery } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import {
  externalOrg,
  matchesMember,
  memberGroups,
  orgsById,
} from "@/chat/channels/channel-admin";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { isPerson } from "@/chat/directory/conversation-members";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import {
  DetailsAddRow,
  DetailsSearch,
} from "@/components/chat/details/details-member-controls";
import { MemberRow } from "@/components/chat/details/member-row";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MembersTab({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const backend = useDirectoryBackend();
  const { me, orgs } = useChatDirectory();
  const [query, setQuery] = useState("");
  const members = useQuery(
    conversationMembersQuery(backend, conversation.workspaceId, conversation.id)
  );
  const orgMap = orgsById(orgs);
  const shown = (members.data?.members ?? []).filter(
    (member) => isPerson(member) && matchesMember(member, query)
  );
  const editable = !conversation.archived;
  return (
    <div className="flex flex-col gap-1 pt-4 pb-3">
      <DetailsSearch label="Find people" onChange={setQuery} value={query} />
      <List>
        {editable ? (
          <DetailsAddRow
            label="Add people"
            onAdd={() => openChannelDialog({ kind: "invite", conversation })}
          >
            <LinkOutNote to={conversation.id}>
              Invite external people
            </LinkOutNote>
          </DetailsAddRow>
        ) : null}
        {members.isSuccess && query !== "" && shown.length === 0 ? (
          <List.Empty>
            <EmptyState.Content>
              <EmptyState.Title>No results</EmptyState.Title>
            </EmptyState.Content>
          </List.Empty>
        ) : null}
        {memberGroups(shown, orgMap).map((group) => (
          <Fragment key={group.label ?? "all"}>
            {group.label === null ? null : (
              <List.Heading className="block h-auto px-2 pt-2.5 pb-1 font-normal text-2xs leading-3.5">
                {group.label}
              </List.Heading>
            )}
            {group.members.map((member) => (
              <MemberRow
                isMe={member.externalId === me}
                key={member.externalId}
                member={member}
                onRemove={
                  editable && member.externalId !== me
                    ? () =>
                        openChannelDialog({
                          kind: "kick",
                          conversation,
                          member,
                        })
                    : null
                }
                org={externalOrg(member, orgMap)}
              />
            ))}
          </Fragment>
        ))}
      </List>
    </div>
  );
}
