import type { Member } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { profileSearch } from "@/chat/chat-view";
import {
  type DirectoryBackend,
  useDirectoryBackend,
} from "@/chat/directory-backend";
import { createMemberResolver } from "@/chat/member-resolver";
import { useChatDirectory } from "@/components/chat/chat-context";

const resolvers = new WeakMap<
  DirectoryBackend,
  ReturnType<typeof createMemberResolver>
>();

const resolverFor = (backend: DirectoryBackend) => {
  const existing = resolvers.get(backend);
  if (existing !== undefined) {
    return existing;
  }
  const created = createMemberResolver(backend.resolveMembers);
  resolvers.set(backend, created);
  return created;
};

function useMember(memberId: string): Member | undefined {
  const backend = useDirectoryBackend();
  const { members, workspaceId } = useChatDirectory();
  const member = members.get(memberId);
  const missing = member === undefined;
  useEffect(() => {
    if (missing && workspaceId !== null) {
      resolverFor(backend)(workspaceId, memberId);
    }
  }, [backend, memberId, missing, workspaceId]);
  return member;
}

const MEMBER_PLACEHOLDER = "Member name";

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
  return (
    <span className={className}>
      {first ? (shown.split(" ")[0] ?? shown) : shown}
    </span>
  );
}

export function MemberLink({
  children,
  className,
  label,
  memberId,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label?: string;
  readonly memberId: ExternalId;
}) {
  return (
    <Link
      aria-label={label}
      className={cn(
        `cursor-pointer rounded-xs underline-offset-2 outline-none hover:underline ${FOCUS_RING}`,
        className
      )}
      data-member-link={memberId}
      search={profileSearch(memberId)}
      to="."
    >
      {children}
    </Link>
  );
}
