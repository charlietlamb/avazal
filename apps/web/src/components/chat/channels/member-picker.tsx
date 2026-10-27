import type { Member } from "@avazal/schema/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, useState } from "react";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import { useDirectoryBackend } from "@/chat/directory-backend";
import {
  peopleDirectoryQuery,
  usergroupsQuery,
} from "@/chat/directory-queries";
import {
  isPickable,
  membersOf,
  type PickerOption,
  pickerOptions,
} from "@/chat/member-picker";
import { FIELD, FIELD_INPUT } from "@/components/chat/channels/field-styles";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { OrgBadge } from "@/components/chat/org-badge";
import { ContactAvatar } from "@/components/mail/contact-avatar";

const ROW =
  "flex h-9 w-full shrink-0 items-center gap-2.5 rounded-md px-2 text-left outline-none enabled:hover:bg-chip focus-visible:bg-chip";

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
        className={cn(ROW, active && "bg-chip")}
        disabled={!pickable}
        onClick={() => onPick(option.members)}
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
      className={cn(ROW, active && "bg-chip")}
      disabled={!pickable}
      onClick={() => onPick([member])}
      type="button"
    >
      <ContactAvatar
        className={cn("rounded-item", state === "member" && "opacity-50")}
        email={member.externalId}
        image={member.avatarUrl}
        name={member.name}
        size="sm"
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

function PickedChip({
  member,
  onRemove,
}: {
  readonly member: Member;
  readonly onRemove: () => void;
}) {
  return (
    <span className="flex h-6 items-center gap-1.5 rounded-item bg-alpha-8 pr-1.5 pl-0.75">
      <ContactAvatar
        className="rounded-tile"
        email={member.externalId}
        image={member.avatarUrl}
        name={member.name}
        size="row"
      />
      <span className="font-medium text-ink text-xs">{member.name}</span>
      <button
        aria-label={`Remove ${member.name}`}
        className="text-ink-subtle text-xs hover:text-ink"
        onClick={onRemove}
        type="button"
      >
        ×
      </button>
    </span>
  );
}

export function MemberPicker({
  existing,
  onChange,
  picked,
  workspaceId,
}: {
  readonly existing: ReadonlySet<string>;
  readonly onChange: (members: readonly Member[]) => void;
  readonly picked: readonly Member[];
  readonly workspaceId: ChatWorkspaceId;
}) {
  const backend = useDirectoryBackend();
  const { orgs } = useChatDirectory();
  const [query, setQuery] = useState("");
  const people = useQuery(peopleDirectoryQuery(backend, workspaceId, query));
  const groups = useQuery(usergroupsQuery(backend, workspaceId));
  const options = pickerOptions({
    existing,
    groups: groups.data?.usergroups ?? [],
    orgs: orgsById(orgs),
    people: people.data ?? [],
    picked,
    query,
  });
  const firstPickable = options.find(isPickable);
  const add = (members: readonly Member[]) => {
    const ids = new Set(picked.map((member) => member.externalId));
    onChange([
      ...picked,
      ...members.filter((member) => !ids.has(member.externalId)),
    ]);
    setQuery("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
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
    <>
      <div
        className={cn(FIELD, "flex min-h-8 flex-wrap items-center gap-1 p-1")}
      >
        {picked.map((member) => (
          <PickedChip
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
          aria-label="Find people"
          autoFocus
          className={cn(FIELD_INPUT, "h-6 px-1.5")}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={picked.length === 0 ? "Search by name or email" : ""}
          value={query}
        />
      </div>
      <div className="flex h-54 flex-col overflow-y-auto">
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
    </>
  );
}
