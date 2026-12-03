import type { Member } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { RecipientField } from "@avazal/ui/components/inputs/recipient-field";
import { cn } from "@avazal/ui/lib/utils";
import { type KeyboardEvent, useId } from "react";
import { orgsById } from "@/chat/channels/channel-admin";
import { AUDIENCE, type InviteAudience } from "@/chat/channels/invite-audience";
import { useListCursor } from "@/chat/commands/use-list-cursor";
import {
  isPickable,
  membersOf,
  type PickerOption,
  pickerOptions,
} from "@/chat/directory/member-picker";
import { usePeople, useUsergroups } from "@/chat/directory/use-directory-data";
import { OptionRow } from "@/components/chat/channels/members/member-option-row";
import { FIELD_INPUT } from "@/components/chat/field-styles";
import { RecipientChip } from "@/components/chat/new-message/recipient-chip";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const optionKey = (option: PickerOption) =>
  option.kind === "group" ? option.group.externalId : option.member.externalId;

export function MemberPicker({
  audience = "people",
  disabled = false,
  existing,
  eligible,
  onChange,
  picked,
  workspaceId,
}: {
  readonly audience?: InviteAudience;
  readonly disabled?: boolean;
  readonly existing: ReadonlySet<string>;
  readonly eligible?: (member: Member) => boolean;
  readonly onChange: (members: readonly Member[]) => void;
  readonly picked: readonly Member[];
  readonly workspaceId: ChatWorkspaceId;
}) {
  const listId = useId();
  const optionId = (option: PickerOption) => `${listId}-${optionKey(option)}`;
  const { orgs } = useChatDirectory();
  const { active, onKey, query, setQuery } = useListCursor();
  const people = usePeople(query, workspaceId);
  const groups = useUsergroups(workspaceId);
  const copy = AUDIENCE[audience];
  const options = pickerOptions({
    existing,
    groups: copy.groups
      ? (groups.data?.usergroups ?? []).filter((group) => !group.disabled)
      : [],
    invitable: copy.invitable,
    orgs: orgsById(orgs),
    people: eligible
      ? (people.data ?? []).filter(eligible)
      : (people.data ?? []),
    picked,
    query,
  });
  const available = options.filter(isPickable);
  const firstPickable = available[Math.min(active, available.length - 1)];
  const add = (members: readonly Member[]) => {
    const ids = new Set(picked.map((member) => member.externalId));
    onChange([
      ...picked,
      ...members.filter((member) => !ids.has(member.externalId)),
    ]);
    setQuery("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (onKey(event.key, available.length)) {
      event.preventDefault();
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
          aria-activedescendant={
            firstPickable === undefined ? undefined : optionId(firstPickable)
          }
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={options.length > 0}
          aria-label={copy.search}
          autoFocus
          className={cn(FIELD_INPUT, "h-6 px-1.5")}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={picked.length === 0 ? copy.placeholder : ""}
          role="combobox"
          value={query}
        />
      </RecipientField>
      <div
        className="flex h-54 flex-col overflow-y-auto"
        id={listId}
        role="listbox"
      >
        {options.map((option) => (
          <OptionRow
            active={option === firstPickable}
            id={optionId(option)}
            key={optionKey(option)}
            onPick={add}
            option={option}
          />
        ))}
      </div>
    </fieldset>
  );
}
