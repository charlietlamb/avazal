import type { Member } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";
import { externalOrg, orgsById } from "@/chat/channels/channel-admin";
import { isPickable, type PickerOption } from "@/chat/directory/member-picker";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { RecipientOption } from "@/components/chat/new-message/recipient-option";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { OrgBadge } from "@/components/chat/workspace/org-badge";
import { ContactAvatar } from "@/contacts/contact-avatar";

const ROW =
  "flex h-8 w-full shrink-0 items-center gap-2.5 rounded-sm px-2 text-left outline-none enabled:hover:bg-menu-selected focus-visible:bg-menu-selected disabled:opacity-55";

export function OptionRow({
  active,
  id,
  onPick,
  option,
}: {
  readonly active: boolean;
  readonly id: string;
  readonly onPick: (members: readonly Member[]) => void;
  readonly option: PickerOption;
}) {
  const { orgs } = useChatDirectory();
  const pickable = isPickable(option);
  if (option.kind === "group") {
    return (
      <RecipientOption
        active={active}
        className={ROW}
        disabled={!pickable}
        id={id}
        onClick={() => onPick(option.members)}
      >
        <span className="flex size-5 shrink-0 items-center justify-center rounded-item bg-alpha-8 font-semibold text-2xs text-ink-secondary leading-3.5">
          @
        </span>
        <span className="min-w-0 flex-1 truncate font-medium text-ink-secondary text-label leading-4">
          {option.group.handle}
        </span>
        <span className="text-ink-subtle text-xs">
          User group · {option.group.memberIds.length}
        </span>
      </RecipientOption>
    );
  }
  const { member, state } = option;
  const org = externalOrg(member, orgsById(orgs));
  return (
    <RecipientOption
      active={active}
      className={ROW}
      disabled={!pickable}
      id={id}
      onClick={() => onPick([member])}
    >
      <ContactAvatar
        className={cn("rounded-item", state === "member" && "opacity-50")}
        email={member.externalId}
        image={member.avatarUrl}
        name={member.name}
        size={20}
      />
      <span
        className={cn(
          "truncate font-medium text-label leading-4",
          state === "member" ? "text-ink-subtle" : "text-ink-secondary"
        )}
      >
        {member.name}
      </span>
      {org === null ? null : <OrgBadge org={org} size="sm" />}
      <span className="min-w-0 flex-1" />
      {state === "external" ? (
        <LinkOutLabel className="text-2xs leading-3.5" />
      ) : (
        <span className="truncate text-ink-subtle text-xs">
          {state === "member" ? "Already in channel" : member.title}
        </span>
      )}
    </RecipientOption>
  );
}
