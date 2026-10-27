import type { Conversation } from "@avazal/schema/chat";
import { Notice } from "@avazal/ui/components/notice";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ComponentType, ReactElement } from "react";
import { externalOrg, externalOrgsOf, orgsById } from "@/chat/channel-admin";
import { firstName } from "@/chat/chat-directory";
import { detailsSearch } from "@/chat/chat-view";
import {
  type ConversationNoticeKind,
  conversationNotice,
} from "@/chat/conversation-notice";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { conversationMembersQuery } from "@/chat/directory-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { GlobeIcon, PendingIcon } from "@/components/chat/chat-icons";
import { LinkOutLabel } from "@/components/chat/link-out-label";

interface NoticeKindView {
  readonly action: ComponentType<{ readonly conversation: Conversation }>;
  readonly icon: ReactElement;
}

const NO_ACTION = () => null;

const NOTICE_KIND: Record<ConversationNoticeKind, NoticeKindView> = {
  external: { icon: <GlobeIcon />, action: NO_ACTION },
  pending: {
    icon: <PendingIcon />,
    action: ({ conversation }) => (
      <Notice.Action render={<LinkOutLabel to={conversation.id} />} />
    ),
  },
  shared: {
    icon: <GlobeIcon />,
    action: () => (
      <Notice.Action render={<Link search={detailsSearch("about")} to="." />}>
        Channel details
      </Notice.Action>
    ),
  },
};

export function ConversationNotice({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const backend = useDirectoryBackend();
  const { members, orgs, workspaceName } = useChatDirectory();
  const byId = orgsById(orgs);
  const channelShared =
    conversation.dmMemberId === null && conversation.shared !== "none";
  const roster = useQuery({
    ...conversationMembersQuery(
      backend,
      conversation.workspaceId,
      conversation.id
    ),
    enabled: channelShared,
  });
  const people = (roster.data?.members ?? []).filter(
    (member) => externalOrg(member, byId) !== null
  );
  const notice = conversationNotice({
    conversation,
    dm:
      conversation.dmMemberId === null
        ? null
        : {
            name: firstName(members, conversation.dmMemberId),
            org: externalOrg(members.get(conversation.dmMemberId), byId),
          },
    home: workspaceName,
    shared:
      roster.data === undefined
        ? null
        : { orgs: externalOrgsOf(people, byId), people: people.length },
  });
  if (notice === null) {
    return null;
  }
  const { action: Action, icon } = NOTICE_KIND[notice.kind];
  return (
    <Notice variant="strip">
      <Notice.Icon render={icon} />
      <Notice.Text>{notice.text}</Notice.Text>
      <Action conversation={conversation} />
    </Notice>
  );
}
