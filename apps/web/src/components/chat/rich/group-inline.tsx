import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { mentionClass } from "@avazal/ui/lib/mention";
import { plural } from "@avazal/ui/lib/plural";
import { FLOATING_PANEL } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useUsergroups } from "@/components/chat/directory/use-directory-data";
import { MemberLink, MemberName } from "@/components/chat/member-link";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { MemberAvatar } from "@/components/chat/rich/member-avatar";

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
      <PopoverContent
        align="start"
        className={cn(FLOATING_PANEL, "flex w-60 flex-col")}
      >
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
