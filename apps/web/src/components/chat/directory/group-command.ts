import type { Usergroup } from "@avazal/schema/chat/chat";
import { UsergroupCommand } from "@avazal/schema/chat/usergroups";
import { Schema } from "effect";

interface GroupDraft {
  readonly description: string;
  readonly handle: string;
  readonly name: string;
}

const validCommand = Schema.is(UsergroupCommand);

export const groupDraft = (group: Usergroup | null): GroupDraft => ({
  description: group?.description ?? "",
  handle: group?.handle ?? "",
  name: group?.name ?? "",
});

export const groupCommand = (
  group: Usergroup | null,
  { description, handle, name }: GroupDraft
): UsergroupCommand | null => {
  const command = group
    ? {
        _tag: "Update",
        id: group.externalId,
        name: name.trim(),
        handle,
        description,
      }
    : { _tag: "Create", name: name.trim(), handle, description };
  return validCommand(command) ? command : null;
};
