import type { Conversation } from "@avazal/schema/chat/chat";
import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import {
  externalOrg,
  matchesMember,
  memberGroups,
  orgsById,
} from "@/chat/channels/channel-admin";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { PlusIcon } from "@/components/chat/channels/channel-icons";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { SearchIcon } from "@/components/chat/chat-icons";
import { MemberRow } from "@/components/chat/details/member-row";
import { FIELD, FIELD_INPUT } from "@/components/chat/field-styles";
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
  const shown = (members.data?.members ?? []).filter((member) =>
    matchesMember(member, query)
  );
  const editable = !conversation.archived;
  return (
    <div className="flex flex-col gap-1 pt-4 pb-3">
      <div className="pb-2">
        <div className={cn(FIELD, "flex h-8 items-center gap-2 px-2.5")}>
          <SearchIcon className="size-3.25 shrink-0 text-ink-faint" />
          <input
            aria-label="Find people or agents"
            className={FIELD_INPUT}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find people or agents"
            value={query}
          />
        </div>
      </div>
      <List>
        {editable ? (
          <List.Row className="h-11 rounded-lg px-2">
            <button
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2.5 text-left outline-none",
                FOCUS_RING
              )}
              onClick={() =>
                openChannelDialog({ kind: "invite", conversation })
              }
              type="button"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-chip text-ink-secondary">
                <PlusIcon />
              </span>
              <span className="font-medium text-ink text-label leading-5">
                Add people
              </span>
            </button>
            <LinkOutNote to={conversation.id}>
              Invite external people
            </LinkOutNote>
          </List.Row>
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
