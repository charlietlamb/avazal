import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { mentionClass } from "@avazal/ui/lib/text/mention";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { useUsergroups } from "@/chat/directory/use-directory-data";
import { MemberLink } from "@/components/chat/members/member-link";
import { MemberName } from "@/components/chat/members/member-name";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { MemberAvatar } from "@/components/chat/rich/inline/member-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function GroupInline({
  inline: { groupId },
}: InlineProps<"GroupMention">) {
  const { me } = useChatDirectory();
  const group = useUsergroups().data?.usergroups.find(
    (entry) => entry.externalId === groupId
  );
  if (group === undefined) {
    return <span className={mentionClass("mention")}>@group</span>;
  }
  const count = group.memberIds.length;
  const mine = me !== null && group.memberIds.includes(me);
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          mentionClass(mine ? "attention" : "mention"),
          `cursor-pointer outline-none ${FOCUS_RING}`
        )}
      >
        @{group.handle}
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-60 flex-col p-1">
        <p className="flex h-6.5 shrink-0 items-center px-2 font-medium text-ink-subtle text-xs leading-4">
          @{group.handle} · {plural(count, "member")}
        </p>
        {group.memberIds.map((memberId) => (
          <MemberLink
            className="flex h-7 shrink-0 items-center gap-2 rounded-item px-2 font-medium text-ink-secondary text-label leading-4 hover:bg-alpha-4 hover:no-underline"
            key={memberId}
            memberId={memberId}
          >
            <MemberAvatar memberId={memberId} />
            <MemberName className="min-w-0 truncate" memberId={memberId} />
            {memberId === me ? (
              <span className="shrink-0 font-normal text-ink-subtle text-xs leading-4">
                you
              </span>
            ) : null}
          </MemberLink>
        ))}
      </PopoverContent>
    </Popover>
  );
}
