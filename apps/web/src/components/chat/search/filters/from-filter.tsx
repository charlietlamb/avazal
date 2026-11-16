import type { ExternalId } from "@avazal/schema/chat/ids";
import { memberSpeaker, membersById } from "@/chat/directory/chat-directory";
import { usePeople } from "@/chat/directory/use-directory-data";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { PickerFilter } from "@/components/chat/search/filters/picker-filter";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import type { PickerOption } from "@/components/pickers/picker-list";

export function FromFilter({
  onChange,
  value,
}: {
  readonly onChange: (id: ExternalId | null) => void;
  readonly value: ExternalId | null;
}) {
  const { members } = useChatDirectory();
  const people = usePeople("").data;
  const directory = people === undefined ? members : membersById(people);
  const options = [...directory.values()]
    .filter((member) => !member.deleted)
    .toSorted((left, right) => left.name.localeCompare(right.name))
    .map(
      (member): PickerOption<ExternalId> => ({
        id: member.externalId,
        label: member.name,
        leading: (
          <ChatAvatar
            size="xs"
            speaker={memberSpeaker(directory, member.externalId)}
          />
        ),
        note: member.title ?? undefined,
      })
    );
  return (
    <PickerFilter
      empty="From anyone"
      label="From"
      onChange={onChange}
      options={options}
      placeholder="Find a person"
      value={value}
    />
  );
}
