import type { Conversation } from "@avazal/schema/chat";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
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
import { NoticeLinkOut } from "@/components/chat/notice-link-out";
import { NOTICE_ACTION, NoticeStrip } from "@/components/chat/notice-strip";

const ICON: Record<ConversationNoticeKind, ReactNode> = {
  external: <GlobeIcon />,
  pending: <PendingIcon />,
  shared: <GlobeIcon />,
};

function NoticeAction({
  conversation,
  kind,
}: {
  readonly conversation: Conversation;
  readonly kind: ConversationNoticeKind;
}) {
  switch (kind) {
    case "shared":
      return (
        <Link className={NOTICE_ACTION} search={detailsSearch("about")} to=".">
          Channel details
        </Link>
      );
    case "pending":
      return <NoticeLinkOut to={conversation.id} />;
    default:
      return null;
  }
}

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
  return (
    <NoticeStrip
      action={<NoticeAction conversation={conversation} kind={notice.kind} />}
      icon={ICON[notice.kind]}
    >
      {notice.text}
    </NoticeStrip>
  );
}
