import type { TimeZoneSetting } from "@avazal/schema/desktop/slack/slack-personal-requests";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT, MENU_NOTE } from "@avazal/ui/lib/popup";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { useMemo } from "react";
import {
  matchingZones,
  zoneName,
  zoneOptions,
} from "@/components/chat/profile/time-zone/time-zones";
import { zoneCity } from "@/components/chat/status/status-time";

export function TimeZoneItems({
  detected,
  now,
  onChange,
  query,
  value,
}: {
  readonly detected: string;
  readonly now: Date;
  readonly onChange: (next: TimeZoneSetting) => void;
  readonly query: string;
  readonly value: TimeZoneSetting;
}) {
  const options = useMemo(
    () => zoneOptions(now, value.timeZone),
    [now, value.timeZone]
  );
  const shown = matchingZones(options, query);
  return (
    <>
      {query.trim() === "" ? (
        <>
          <DropdownMenuCheckboxItem
            checked={value.automatic}
            closeOnClick
            onCheckedChange={() =>
              onChange({ automatic: true, timeZone: detected })
            }
          >
            <span className="flex-1 truncate">Set automatically</span>
            <span className={MENU_HINT}>
              {zoneCity(detected)} · {zoneName(detected, now, "shortOffset")}
            </span>
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
        </>
      ) : null}
      {shown.length === 0 ? (
        <p className={MENU_NOTE}>No time zones match</p>
      ) : (
        shown.map((option) => (
          <DropdownMenuCheckboxItem
            checked={!value.automatic && option.id === value.timeZone}
            closeOnClick
            key={option.id}
            label={option.city}
            onCheckedChange={() =>
              onChange({ automatic: false, timeZone: option.id })
            }
          >
            <span className="w-16 shrink-0 text-ink-subtle tabular-nums">
              {option.offset}
            </span>
            <span className="flex-1 truncate">{option.city}</span>
            <span className={MENU_HINT}>{clock12(now, option.id)}</span>
          </DropdownMenuCheckboxItem>
        ))
      )}
    </>
  );
}
