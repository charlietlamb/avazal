import type { ExternalId } from "@avazal/schema/chat-ids";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import { ClockIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { memberSpeaker } from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { profileQuery } from "@/chat/directory-queries";
import { shortcodeText } from "@/chat/emoji";
import { presenceLook } from "@/chat/realtime-model";
import { useLivePresence } from "@/chat/use-realtime";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { placeholderProfile } from "@/components/chat/directory/directory-placeholders";
import { MentionCardMenu } from "@/components/chat/mention-card-menu";
import { useOpenDirectMessage } from "@/components/chat/new-message/use-open-dm";
import { PresenceDot } from "@/components/chat/presence-dot";

const QUIET_BUTTON =
  "flex h-7 items-center justify-center rounded-control bg-tab font-medium text-ink-menu text-label leading-4 outline-none ring-1 ring-border ring-inset transition-colors hover:bg-alpha-8 focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60 data-popup-open:bg-alpha-8 data-popup-open:ring-line-strong";

export function MentionCard({ memberId }: { readonly memberId: ExternalId }) {
  const backend = useDirectoryBackend();
  const { me, members, now, workspaceId } = useChatDirectory();
  const known = members.get(memberId);
  const query = useQuery({
    ...profileQuery(backend, workspaceId, memberId),
    placeholderData:
      known === undefined ? undefined : { member: known, presence: null },
  });
  const { member, presence: fetched } =
    query.data ?? placeholderProfile(memberId);
  const self = memberId === me;
  const presence = useLivePresence(self ? null : memberId, fetched);
  const look = presenceLook(presence, now);
  const status = member.status?.text ? member.status : null;
  const openDm = useOpenDirectMessage();
  return (
    <SkeletonScope loading={query.data === undefined}>
      <div className="flex flex-col gap-3 p-3.5">
        <div className="flex min-w-0 gap-3">
          <span className="relative size-12 shrink-0">
            <ChatAvatar size="lg" speaker={memberSpeaker(members, memberId)} />
            {look === null ? null : (
              <PresenceDot
                className="absolute -right-0.75 -bottom-0.75 size-3 outline-[2.5px] outline-raised"
                dot={look.dot}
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
            {chatClock(now, member.timeZone)} local time
          </p>
        )}
        <div className="flex gap-2">
          <button
            className={cn(QUIET_BUTTON, "flex-1 px-3")}
            disabled={openDm.isPending}
            onClick={() => openDm.mutate([memberId])}
            type="button"
          >
            Message
          </button>
          <MentionCardMenu
            className={cn(QUIET_BUTTON, "size-7 shrink-0")}
            member={member}
          />
        </div>
      </div>
    </SkeletonScope>
  );
}
