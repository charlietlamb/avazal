import type { TimeZoneSetting } from "@avazal/schema/desktop/slack/slack-personal-requests";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { FIELD_SURFACE } from "@avazal/ui/lib/field";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { useRef, useState } from "react";
import { Caret } from "@/components/chat/controls/select-caret";
import { TimeZoneItems } from "@/components/chat/profile/time-zone/time-zone-items";
import { zoneName } from "@/components/chat/profile/time-zone/time-zones";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { zoneCity } from "@/components/chat/status/status-time";
import { browserTimeZone } from "@/lib/browser-time-zone";

export function TimeZonePicker({
  disabled,
  id,
  onChange,
  value,
}: {
  readonly disabled: boolean;
  readonly id: string;
  readonly onChange: (next: TimeZoneSetting) => void;
  readonly value: TimeZoneSetting;
}) {
  const { now } = useChatDirectory();
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        setQuery("");
        if (open) {
          requestAnimationFrame(() => field.current?.focus());
        }
      }}
    >
      <DropdownMenuTrigger
        className={cn(
          FIELD_SURFACE,
          FOCUS_RING,
          "flex h-8 items-center gap-2 px-2.5 text-label outline-none disabled:opacity-60 data-popup-open:ring-edge"
        )}
        disabled={disabled}
        id={id}
      >
        <span className="truncate text-ink">{zoneCity(value.timeZone)}</span>
        <span className="flex-1 truncate text-left text-ink-subtle tabular-nums">
          {value.automatic ? "Automatic · " : ""}
          {zoneName(value.timeZone, now, "shortOffset")} ·{" "}
          {clock12(now, value.timeZone)}
        </span>
        <Caret />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-80 overflow-y-auto" sideOffset={4}>
        <PickerSearch
          inputRef={field}
          label="Search time zones"
          onChange={setQuery}
          value={query}
        />
        <TimeZoneItems
          detected={browserTimeZone()}
          now={now}
          onChange={onChange}
          query={query}
          value={value}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
