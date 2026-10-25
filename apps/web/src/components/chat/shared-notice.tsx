import type { ChatOrg, Conversation } from "@avazal/schema/chat";
import { useQuery } from "@tanstack/react-query";
import { externalOrg, externalOrgsOf, orgsById } from "@/chat/channel-admin";
import { firstName } from "@/chat/chat-directory";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { conversationMembersQuery } from "@/chat/directory-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { InfoIcon } from "@/components/chat/chat-icons";

const names = (orgs: readonly ChatOrg[]) => {
  const list = orgs.map((org) => org.name);
  return list.length < 2
    ? (list[0] ?? "")
    : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
};

function Notice({ children }: { readonly children: string }) {
  return (
    <p className="flex h-9 shrink-0 items-center gap-2 border-border border-b pr-3 pl-6 text-ink-muted text-xs">
      <InfoIcon className="size-3.5 shrink-0 text-ink-subtle" />
      <span className="truncate">{children}</span>
    </p>
  );
}

function SharedChannelNotice({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const backend = useDirectoryBackend();
  const { orgs } = useChatDirectory();
  const members = useQuery(
    conversationMembersQuery(backend, conversation.workspaceId, conversation.id)
  );
  if (conversation.shared === "pending") {
    return (
      <Notice>
        Waiting for the other company to accept. Only your team can see it until
        then.
      </Notice>
    );
  }
  const external = externalOrgsOf(members.data?.members ?? [], orgsById(orgs));
  const together = external.length > 1 ? "every company" : "both companies";
  return (
    <Notice>
      {members.data === undefined
        ? ""
        : `Shared with ${names(external) || "another company"}. People at ${together} can read everything here.`}
    </Notice>
  );
}

export function SharedNotice({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const { members, orgs } = useChatDirectory();
  if (conversation.dmMemberId !== null) {
    const org = externalOrg(
      members.get(conversation.dmMemberId),
      orgsById(orgs)
    );
    return org === null ? null : (
      <Notice>
        {`${firstName(members, conversation.dmMemberId)} works at ${org.name}. Be careful sharing anything internal.`}
      </Notice>
    );
  }
  return conversation.shared === "none" ? null : (
    <SharedChannelNotice conversation={conversation} />
  );
}
