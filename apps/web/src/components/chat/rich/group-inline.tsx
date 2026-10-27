import { Pill } from "@avazal/ui/components/pill";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { pillClass } from "@avazal/ui/lib/pill";
import { plural } from "@avazal/ui/lib/plural";
import { FLOATING_PANEL } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { UsersThreeIcon } from "@phosphor-icons/react";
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
    return (
      <Pill className="gap-1" variant="inline">
        <Pill.Icon render={<UsersThreeIcon weight="bold" />} />
        <Pill.Label>group</Pill.Label>
      </Pill>
    );
  }
  const count = group.memberIds.length;
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`@${group.handle}`}
        className={pillClass({ variant: "inline" }, "cursor-pointer gap-1")}
      >
        <Pill.Icon render={<UsersThreeIcon weight="bold" />} />
        <Pill.Label>{group.handle}</Pill.Label>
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
