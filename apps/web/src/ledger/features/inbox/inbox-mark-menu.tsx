import { IconButton } from "@/ledger/components/controls/icon-button";
import { clockGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Menu } from "@/ledger/components/menu/menu";
import type { InboxMarking } from "@/ledger/features/inbox/use-inbox-mark";

const HOUR_MS = 3_600_000;

const later = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

const tomorrowMorning = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return date;
};

const snoozed = (until: () => Date) => (): InboxMarking => ({
  mark: "snoozed",
  until: until().toISOString(),
});

const MARKS: readonly {
  readonly label: string;
  readonly marking: () => InboxMarking;
}[] = [
  { label: "Snooze for 3 hours", marking: snoozed(() => later(3)) },
  { label: "Snooze until tomorrow", marking: snoozed(tomorrowMorning) },
  { label: "Snooze for a week", marking: snoozed(() => later(24 * 7)) },
  { label: "Not mine", marking: () => ({ mark: "not_mine" }) },
  { label: "Not an ask", marking: () => ({ mark: "not_ask" }) },
];

export function InboxMarkMenu({
  onMark,
}: {
  readonly onMark: (marking: InboxMarking) => void;
}) {
  return (
    <Menu>
      <Menu.Trigger
        render={
          <IconButton
            aria-label="Snooze or mark"
            className="text-ink-faint"
            glyph={clockGlyph}
            size={15}
          />
        }
      />
      <Menu.Popup>
        {MARKS.map(({ label, marking }) => (
          <Menu.Item key={label} onClick={() => onMark(marking())}>
            {label}
          </Menu.Item>
        ))}
      </Menu.Popup>
    </Menu>
  );
}
