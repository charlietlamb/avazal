import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useState } from "react";
import type { AppOption, AppSelect } from "@/chat/app-content/app-content";
import { isInvitable } from "@/chat/channels/channel-admin";
import { useActionScope } from "@/components/chat/blocks/block-actions";
import type { ControlProps } from "@/components/chat/controls/control-props";
import { SelectFace } from "@/components/chat/controls/select-face";
import { faceClass } from "@/components/chat/controls/select-face-class";
import { withValue } from "@/components/chat/controls/with-value";
import type { ChatDirectory } from "@/components/chat/shell/chat-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const CHOOSABLE: Record<AppSelect["source"], boolean> = {
  static: true,
  users: true,
  conversations: true,
  channels: true,
  external: false,
};

const optionsFor = (
  select: AppSelect,
  directory: ChatDirectory
): readonly AppOption[] => {
  switch (select.source) {
    case "users":
      return [...directory.members.values()]
        .filter(isInvitable)
        .map((member) => ({
          label: member.name,
          value: member.externalId,
          description: null,
          url: null,
        }));
    case "conversations":
    case "channels":
      return [...directory.conversations.values()]
        .filter(
          (conversation) =>
            conversation.name !== null &&
            (select.source === "conversations" ||
              conversation.kind === "channel")
        )
        .map((conversation) => ({
          label: conversation.name ?? "",
          value: conversation.externalId,
          description: null,
          url: null,
        }));
    default:
      return select.options;
  }
};

export function SelectControl({
  control: { select },
  id,
}: ControlProps<"select">) {
  const directory = useChatDirectory();
  const scope = useActionScope();
  const [selected, setSelected] = useState<readonly string[]>(select.initial);
  const options = optionsFor(select, directory);
  const labels = new Map(options.map((entry) => [entry.value, entry.label]));
  const face = (
    <SelectFace labels={labels} select={select} selected={selected} />
  );
  if (scope.mode !== "inline" || !CHOOSABLE[select.source]) {
    return (
      <button
        className={faceClass(select)}
        disabled={scope.mode === "none"}
        onClick={() => scope.run(id, select.action, null)}
        type="button"
      >
        {face}
      </button>
    );
  }
  const choose = (value: string, on: boolean) => {
    const next = select.multi
      ? [...selected.filter((entry) => entry !== value), ...(on ? [value] : [])]
      : [value];
    setSelected(next);
    scope.run(id, withValue(select.action, value), select.confirm);
  };
  const checked = new Set(selected);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={faceClass(select)}
        disabled={scope.pending !== null}
      >
        {face}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-72 min-w-50">
        {options.map((entry) => (
          <DropdownMenuCheckboxItem
            checked={checked.has(entry.value)}
            closeOnClick={!select.multi}
            key={entry.value}
            onCheckedChange={(on) => choose(entry.value, on)}
          >
            {entry.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
