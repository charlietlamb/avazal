import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { externalOrg } from "@/chat/directory/people-filters";
import { presenceLook } from "@/chat/realtime/realtime-model";
import { useLivePresence } from "@/chat/realtime/use-realtime";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MemberSuggestion({
  query,
  suggestion: { member, outside },
}: SuggestionProps<"member">) {
  const { now, orgs } = useChatDirectory();
  const presence = presenceLook(useLivePresence(member.externalId), now);
  const detail = [
    externalOrg(member, orgs)?.name ?? member.title,
    outside ? "Not in channel" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <SuggestionMenu.Lead>
        <ChatAvatar
          size="row"
          speaker={{
            id: member.externalId,
            name: member.name,
            imageUrl: member.avatarUrl,
            emoji: null,
            isApp: member.kind !== "person",
          }}
        />
      </SuggestionMenu.Lead>
      <SuggestionMenu.Name match={query}>{member.name}</SuggestionMenu.Name>
      {detail ? <SuggestionMenu.Detail>{detail}</SuggestionMenu.Detail> : null}
      {presence === null ? null : (
        <Avatar.Presence className="size-1.75 shrink-0" status={presence.dot} />
      )}
    </>
  );
}
