import type { ChatOrg, Member } from "@avazal/schema/chat/chat";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { profileSearch } from "@/chat/search/chat-search-patches";
import { MemberPhoto } from "@/components/chat/profile/photo/member-photo";

const TAG =
  "flex h-4 items-center rounded-tile px-1.25 text-2xs text-ink-muted";

export function PersonCard({
  member,
  org,
  self,
}: {
  readonly member: Member;
  readonly org: ChatOrg | null;
  readonly self: boolean;
}) {
  return (
    <Link
      className={cn(
        "group flex w-50.75 shrink-0 flex-col gap-2 rounded-md text-left outline-none",
        FOCUS_RING
      )}
      search={profileSearch(member.externalId)}
      to="."
    >
      <MemberPhoto
        className="size-50.75 rounded-md transition-opacity group-hover:opacity-90"
        member={member}
        width={203}
      />
      <span className="flex flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium text-ink text-label leading-5">
            {member.name}
          </span>
          {self ? (
            <span className="shrink-0 text-ink-subtle text-label leading-5">
              That's you
            </span>
          ) : null}
          {member.guest ? (
            <span className={cn(TAG, "bg-chip")}>Guest</span>
          ) : null}
          {org === null ? null : (
            <span className={cn(TAG, "shadow-line")}>{org.name}</span>
          )}
        </span>
        <span className="h-4 truncate text-ink-muted text-xs leading-4">
          {member.title ?? ""}
        </span>
      </span>
    </Link>
  );
}
