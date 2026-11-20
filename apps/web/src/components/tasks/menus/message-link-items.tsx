import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { ChatCircleIcon, LinkIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { PickerSearch } from "@/components/tasks/menus/picker-search";
import { slackMessageRef } from "@/tasks/links/task-message";

export function MessageLinkItems({
  onLink,
}: {
  readonly onLink: (ref: TaskRef) => void;
}) {
  const [search, setSearch] = useState("");
  const ref = slackMessageRef(search);
  return (
    <>
      <PickerSearch
        glyph={<LinkIcon />}
        label="Paste a Slack message link"
        onChange={setSearch}
        value={search}
      />
      {ref !== null && (
        <DropdownMenuItem onClick={() => onLink(ref)}>
          <ChatCircleIcon />
          Link this message
        </DropdownMenuItem>
      )}
      {ref === null && search.trim() !== "" && (
        <p className={MENU_NOTE} role="status">
          That isn’t a Slack message link.
        </p>
      )}
    </>
  );
}
