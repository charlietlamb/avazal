import type { Member } from "@avazal/schema/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { RecipientField } from "@avazal/ui/components/recipient-field";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, useState } from "react";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import { useDirectoryBackend } from "@/chat/directory-backend";
import {
  peopleDirectoryQuery,
  peopleMatching,
  usergroupsQuery,
} from "@/chat/directory-queries";
import {
  isPickable,
  membersOf,
  type PickerOption,
  pickerOptions,
} from "@/chat/member-picker";
import { FIELD_INPUT } from "@/components/chat/channels/field-styles";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { RecipientChip } from "@/components/chat/new-message/recipient-chip";
import { OrgBadge } from "@/components/chat/org-badge";
import { ContactAvatar } from "@/contacts/contact-avatar";

const ROW =
  "flex h-8 w-full shrink-0 items-center gap-2.5 rounded-sm px-2 text-left outline-none enabled:hover:bg-menu-selected focus-visible:bg-menu-selected disabled:opacity-55";

function OptionRow({
  active,
  onPick,
  option,
}: {
  readonly active: boolean;
  readonly onPick: (members: readonly Member[]) => void;
  readonly option: PickerOption;
}) {
  const { orgs } = useChatDirectory();
  const pickable = isPickable(option);
  if (option.kind === "group") {
    return (
      <button
        aria-selected={active}
        className={cn(ROW, active && "bg-menu-selected")}
        disabled={!pickable}
        onClick={() => onPick(option.members)}
        role="option"
        type="button"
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
      </button>
    );
  }
  const { member, state } = option;
  const org = externalOrg(member, orgsById(orgs));
  return (
    <button
      aria-selected={active}
      className={cn(ROW, active && "bg-menu-selected")}
      disabled={!pickable}
      onClick={() => onPick([member])}
      role="option"
      type="button"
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
    </button>
  );
}

export function MemberPicker({
  disabled = false,
  existing,
  eligible,
  onChange,
  picked,
  workspaceId,
}: {
  readonly disabled?: boolean;
  readonly existing: ReadonlySet<string>;
  readonly eligible?: (member: Member) => boolean;
  readonly onChange: (members: readonly Member[]) => void;
  readonly picked: readonly Member[];
  readonly workspaceId: ChatWorkspaceId;
}) {
  const backend = useDirectoryBackend();
  const { orgs } = useChatDirectory();
  const [choice, setChoice] = useState({ query: "", active: 0 });
  const query = choice.query;
  const setQuery = (value: string) => setChoice({ query: value, active: 0 });
  const people = useQuery({
    ...peopleDirectoryQuery(backend, workspaceId),
    select: peopleMatching(query),
  });
  const groups = useQuery(usergroupsQuery(backend, workspaceId));
  const options = pickerOptions({
    existing,
    groups: (groups.data?.usergroups ?? []).filter((group) => !group.disabled),
    orgs: orgsById(orgs),
    people: eligible
      ? (people.data ?? []).filter(eligible)
      : (people.data ?? []),
    picked,
    query,
  });
  const available = options.filter(isPickable);
  const firstPickable =
    available[Math.min(choice.active, available.length - 1)];
  const add = (members: readonly Member[]) => {
    const ids = new Set(picked.map((member) => member.externalId));
    onChange([
      ...picked,
      ...members.filter((member) => !ids.has(member.externalId)),
    ]);
    setQuery("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setChoice((current) => ({
        ...current,
        active: Math.max(
          0,
          Math.min(current.active + step, available.length - 1)
        ),
      }));
    }
    if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      if (firstPickable !== undefined) {
        add(membersOf(firstPickable));
      }
    }
    if (event.key === "Backspace" && query === "" && picked.length > 0) {
      onChange(picked.slice(0, -1));
    }
  };
  return (
    <fieldset className="contents" disabled={disabled}>
      <RecipientField>
        {picked.map((member) => (
          <RecipientChip
            key={member.externalId}
            member={member}
            onRemove={() =>
              onChange(
                picked.filter(
                  (candidate) => candidate.externalId !== member.externalId
                )
              )
            }
          />
        ))}
        <input
          aria-autocomplete="list"
          aria-controls="member-results"
          aria-expanded={options.length > 0}
          aria-label="Find people"
          autoFocus
          className={cn(FIELD_INPUT, "h-6 px-1.5")}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={picked.length === 0 ? "Search by name or email" : ""}
          role="combobox"
          value={query}
        />
      </RecipientField>
      <div
        className="flex h-54 flex-col overflow-y-auto"
        id="member-results"
        role="listbox"
      >
        {options.map((option) => (
          <OptionRow
            active={option === firstPickable}
            key={
              option.kind === "group"
                ? option.group.externalId
                : option.member.externalId
            }
            onPick={add}
            option={option}
          />
        ))}
      </div>
    </fieldset>
  );
}
