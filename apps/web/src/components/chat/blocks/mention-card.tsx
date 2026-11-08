import type { ExternalId } from "@avazal/schema/chat/ids";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { Button } from "@avazal/ui/components/buttons/button";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { ClockIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { profileQuery } from "@/chat/directory/directory-queries";
import { presenceLook } from "@/chat/realtime/realtime-model";
import { useLivePresence } from "@/chat/realtime/use-realtime";
import { isAppMember } from "@/chat/workspace/app-profile";
import { MentionCardMenu } from "@/components/chat/blocks/mention-card-menu";
import { placeholderProfile } from "@/components/chat/directory/directory-placeholders";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useOpenDirectMessage } from "@/components/chat/new-message/use-open-dm";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { InlineError } from "@/components/errors/inline-error";

export function MentionCard({ memberId }: { readonly memberId: ExternalId }) {
  const backend = useDirectoryBackend();
  const { me, members, now, workspaceId } = useChatDirectory();
  const known = members.get(memberId);
  const query = useQuery({
    ...profileQuery(backend, workspaceId, memberId),
    placeholderData:
      known === undefined ? undefined : { member: known, presence: null },
  });
  const { member, presence: fetched } = query.data ?? {
    ...placeholderProfile(memberId),
    ...(known ? { member: known } : {}),
  };
  const self = memberId === me;
  const presence = useLivePresence(self ? null : memberId, fetched);
  const look = presenceLook(presence, now);
  const status = member.status?.text ? member.status : null;
  const openDm = useOpenDirectMessage("toast");
  return (
    <SkeletonScope loading={query.isPending}>
      <div className="flex flex-col gap-3 p-3.5">
        <div className="flex min-w-0 gap-3">
          <span className="relative size-12 shrink-0">
            <ChatAvatar size="lg" speaker={memberSpeaker(members, memberId)} />
            {look === null ? null : (
              <Avatar.Presence
                className="absolute -right-0.75 -bottom-0.75 size-3 outline-[2.5px] outline-raised"
                status={look.dot}
              />
            )}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="truncate font-semibold text-ink text-title">
              {member.name}
            </p>
            {member.title === null ? null : (
              <p className="truncate text-ink-muted text-label leading-4.5">
                {member.title}
              </p>
            )}
            {status === null ? null : (
              <p className="truncate text-ink-faint text-xs leading-4">
                {status.emoji === null
                  ? status.text
                  : `${shortcodeText(status.emoji)} ${status.text}`}
              </p>
            )}
          </div>
        </div>
        {member.timeZone === null ? null : (
          <p className="flex items-center gap-1.5 text-ink-muted text-xs leading-4">
            <ClockIcon className="size-3 shrink-0" weight="bold" />
            {clock12(now, member.timeZone)} local time
          </p>
        )}
        {query.isError ? (
          <InlineError
            error={query.error}
            onRetry={() => {
              query.refetch().catch(() => undefined);
            }}
            subject="this profile"
          />
        ) : null}
        <div className="flex gap-2">
          {isAppMember(member) ? null : (
            <Button
              className="flex-1 px-3"
              disabled={openDm.isPending}
              onClick={() => openDm.mutate([memberId])}
              size="compact-md"
              variant="soft"
            >
              Message
            </Button>
          )}
          <MentionCardMenu
            className={cn(
              buttonVariants({ size: "compact-md", variant: "soft" }),
              "size-7 shrink-0"
            )}
            member={member}
          />
        </div>
      </div>
    </SkeletonScope>
  );
}
