import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { externalOrg } from "@/chat/people-filters";
import { presenceLook } from "@/chat/realtime-model";
import { useLivePresence } from "@/chat/use-realtime";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";

export function MemberSuggestion({
  query,
  suggestion: { member },
}: SuggestionProps<"member">) {
  const { now, orgs } = useChatDirectory();
  const presence = presenceLook(useLivePresence(member.externalId), now);
  const detail = externalOrg(member, orgs)?.name ?? member.title;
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
