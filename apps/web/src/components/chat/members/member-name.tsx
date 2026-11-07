import { cn } from "@avazal/ui/lib/utils";
import { firstWord } from "@/chat/directory/chat-directory";
import { useMember } from "@/components/chat/members/use-member";

export function MemberName({
  className,
  first = false,
  memberId,
  name,
}: {
  readonly className?: string;
  readonly first?: boolean;
  readonly memberId: string;
  readonly name?: string;
}) {
  const member = useMember(memberId);
  if (member === undefined) {
    return (
      <span className={cn("skeleton-text", className)} data-resolving="">
        {MEMBER_PLACEHOLDER}
      </span>
    );
  }
  const shown = name ?? member.name;
  return <span className={className}>{first ? firstWord(shown) : shown}</span>;
}

const MEMBER_PLACEHOLDER = "Member name";
