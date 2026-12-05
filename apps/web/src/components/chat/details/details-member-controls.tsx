import { Input } from "@avazal/ui/components/inputs/input";
import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { PlusIcon } from "@/components/chat/channels/channel-icons";
import { SearchIcon } from "@/components/chat/chat-icons";
import { FIELD } from "@/components/chat/field-styles";

export function DetailsSearch({
  label,
  onChange,
  value,
}: {
  readonly label: string;
  readonly onChange: (value: string) => void;
  readonly value: string;
}) {
  return (
    <div className="pb-2">
      <div className={cn(FIELD, "flex h-8 items-center gap-2 px-2.5")}>
        <SearchIcon className="size-3.25 shrink-0 text-ink-faint" />
        <Input
          aria-label={label}
          className="leading-4"
          onChange={(event) => onChange(event.target.value)}
          placeholder={label}
          value={value}
          variant="inline"
        />
      </div>
    </div>
  );
}

export function DetailsAddRow({
  children,
  label,
  onAdd,
}: {
  readonly children?: ReactNode;
  readonly label: string;
  readonly onAdd: () => void;
}) {
  return (
    <List.Row className="h-11 rounded-lg px-2">
      <button
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2.5 text-left outline-none",
          FOCUS_RING
        )}
        onClick={onAdd}
        type="button"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-chip text-ink-secondary">
          <PlusIcon />
        </span>
        <span className="font-medium text-ink text-label leading-5">
          {label}
        </span>
      </button>
      {children}
    </List.Row>
  );
}
