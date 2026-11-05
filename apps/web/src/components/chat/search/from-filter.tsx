import type { ExternalId } from "@avazal/schema/chat-ids";
import { memberSpeaker, membersById } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { usePeople } from "@/components/chat/directory/use-directory-data";
import {
  PickerFilter,
  type PickerOption,
} from "@/components/chat/search/picker-filter";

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
      label="From"
      onChange={onChange}
      options={options}
      placeholder="Find a person"
      value={value}
    />
  );
}
