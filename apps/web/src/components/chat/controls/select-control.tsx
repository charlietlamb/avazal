import { ExternalId } from "@avazal/schema/chat-ids";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { SOFT_FILL } from "@avazal/ui/lib/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon, XIcon } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import type { AppOption, AppSelect } from "@/chat/app-content/app-content";
import { memberSpeaker } from "@/chat/chat-directory";
import { useActionScope } from "@/components/chat/block-actions";
import { BLOCK_CONTROL } from "@/components/chat/block-button";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import type { ChatDirectory } from "@/components/chat/chat-context";
import { useChatDirectory } from "@/components/chat/chat-context";
import type { ControlProps } from "@/components/chat/controls/control-props";

export const CONTROL_FACE = cn(
  BLOCK_CONTROL,
  SOFT_FILL,
  "h-7 gap-1.5 rounded-control px-2.5 font-normal text-ink-menu text-label leading-4 data-popup-open:bg-alpha-8"
);

const VALUE = "min-w-0 flex-1 truncate text-left";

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
        .filter((member) => member.kind === "person" && !member.deleted)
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

function OptionLabel({
  label,
  select,
  value,
}: {
  readonly label: string;
  readonly select: AppSelect;
  readonly value: string;
}) {
  const { members } = useChatDirectory();
  if (select.source === "users") {
    return (
      <>
        <ChatAvatar
          size="xs"
          speaker={memberSpeaker(members, ExternalId.make(value))}
        />
        <span className={VALUE}>{label}</span>
      </>
    );
  }
  if (select.source === "conversations" || select.source === "channels") {
    return (
      <>
        <span className="text-ink-subtle">#</span>
        <span className={VALUE}>{label}</span>
      </>
    );
  }
  return <span className={VALUE}>{label}</span>;
}

const Caret = () => (
  <CaretDownIcon className="size-2.5 shrink-0 text-ink-faint" weight="bold" />
);

function Chip({ children }: { readonly children: ReactNode }) {
  return (
    <span className="flex h-5 items-center gap-1 rounded-item bg-chip px-1.5 font-medium text-ink text-xs">
      {children}
      <XIcon className="size-2.5 text-ink-subtle" />
    </span>
  );
}

function SelectFace({
  labels,
  select,
  selected,
}: {
  readonly labels: ReadonlyMap<string, string>;
  readonly select: AppSelect;
  readonly selected: readonly string[];
}) {
  const placeholder = (
    <span className={cn(VALUE, "text-ink-subtle")}>
      {select.placeholder ?? "Select an option"}
    </span>
  );
  if (select.multi) {
    return (
      <>
        {selected.map((value) => (
          <Chip key={value}>{labels.get(value) ?? value}</Chip>
        ))}
        {placeholder}
        <Caret />
      </>
    );
  }
  const [value] = selected;
  return (
    <>
      {value === undefined ? (
        placeholder
      ) : (
        <OptionLabel
          label={labels.get(value) ?? value}
          select={select}
          value={value}
        />
      )}
      <Caret />
    </>
  );
}

const faceClass = (select: AppSelect) =>
  cn(
    CONTROL_FACE,
    "w-50 pr-2",
    select.source === "users" && "pl-1.5",
    select.multi && "h-auto min-h-7 w-105 max-w-full flex-wrap gap-1 py-1 pl-1"
  );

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
    scope.run(
      id,
      select.action === null ? null : { ...select.action, value },
      select.confirm
    );
  };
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
            checked={selected.includes(entry.value)}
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
