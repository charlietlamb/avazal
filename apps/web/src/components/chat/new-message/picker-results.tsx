import { cn } from "@avazal/ui/lib/utils";
import { Fragment, type ReactNode } from "react";
import type { PickerItem } from "@/components/chat/new-message/new-message-picker";
import { MemberPhoto } from "@/components/chat/profile/member-photo";

const SECTION: Readonly<Record<PickerItem["kind"], string>> = {
  person: "People",
  channel: "Channels",
  group: "User groups",
};

const TILE =
  "flex size-5 shrink-0 items-center justify-center rounded-item text-2xs leading-3.5";

const keyOf = (item: PickerItem) => {
  switch (item.kind) {
    case "person":
      return item.member.externalId;
    case "channel":
      return item.conversation.id;
    default:
      return item.group.externalId;
  }
};

const partsOf = (
  item: PickerItem
): {
  readonly icon: ReactNode;
  readonly name: string;
  readonly note: string;
} => {
  switch (item.kind) {
    case "person":
      return {
        icon: (
          <MemberPhoto
            className="size-5 rounded-item text-2xs leading-3.5"
            member={item.member}
          />
        ),
        name: item.member.name,
        note: item.member.title ?? "",
      };
    case "channel":
      return {
        icon: <span className={cn(TILE, "text-ink-muted text-label")}>#</span>,
        name: item.conversation.name ?? "",
        note: "Opens the channel",
      };
    default:
      return {
        icon: (
          <span className={cn(TILE, "bg-alpha-8 text-ink-secondary")}>@</span>
        ),
        name: item.group.handle,
        note:
          item.adds.length === 1
            ? "Adds 1 person"
            : `Adds ${item.adds.length} people`,
      };
  }
};

export function PickerResults({
  active,
  items,
  onChoose,
}: {
  readonly active: number;
  readonly items: readonly PickerItem[];
  readonly onChoose: (item: PickerItem) => void;
}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="p-1.5">
      <div
        className="flex flex-col rounded-lg border-edge border-thin bg-raised p-1 shadow-floating"
        role="listbox"
      >
        {items.map((item, index) => {
          const { icon, name, note } = partsOf(item);
          const heading = index === 0 || items[index - 1]?.kind !== item.kind;
          return (
            <Fragment key={keyOf(item)}>
              {heading ? (
                <p className="px-2 pt-1.5 pb-1 text-2xs text-ink-subtle leading-3.5">
                  {SECTION[item.kind]}
                </p>
              ) : null}
              <button
                aria-selected={index === active}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-2.5 rounded-item px-2 text-left outline-none",
                  index === active && "bg-chip"
                )}
                onClick={() => onChoose(item)}
                onMouseDown={(event) => event.preventDefault()}
                role="option"
                type="button"
              >
                {icon}
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate font-medium text-label leading-4",
                    index === active ? "text-ink" : "text-ink-secondary"
                  )}
                >
                  {name}
                </span>
                <span className="shrink-0 text-2xs text-ink-subtle leading-3.5">
                  {note}
                </span>
              </button>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
