import {
  chevronDownGlyph,
  chevronRightGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { itemHolds, type LogItem } from "@/ledger/features/log/group-events";
import { LogDayHeader } from "@/ledger/features/log/log-day-header";
import { LogRow } from "@/ledger/features/log/log-row";
import { useLogRuns } from "@/ledger/features/log/log-runs-context";
import { recordingRunSummary } from "@/ledger/features/log/recording-run";
import type { useSourceOf } from "@/ledger/features/log/use-log-events";
import { runFace } from "@/ledger/features/timeline/check-outcome";
import { RunBadge } from "@/ledger/features/timeline/run-badge";

export function LogListItem({
  item,
  first,
  openId,
  onOpen,
  sourceOf,
}: {
  readonly first: boolean;
  readonly item: LogItem;
  readonly onOpen: (id: string | undefined) => void;
  readonly openId: string | undefined;
  readonly sourceOf: ReturnType<typeof useSourceOf>;
}) {
  const { toggle } = useLogRuns();
  if (item.kind === "day") {
    return (
      <div className={first ? undefined : "pt-2"}>
        <LogDayHeader label={item.label} />
      </div>
    );
  }
  if (item.kind === "event") {
    return (
      <LogRow
        event={item.event}
        onOpen={onOpen}
        selected={item.event.id === openId}
        source={sourceOf(item.event)}
      />
    );
  }
  const [latest] = item.events;
  if (!latest) {
    return null;
  }
  const summary = recordingRunSummary(latest, item.events);
  return (
    <LogRow
      event={runFace(latest, item.events)}
      expanded={item.open ?? false}
      onOpen={() => {
        toggle(item.events);
        if (!item.open) {
          onOpen(latest.id);
        }
      }}
      selected={itemHolds(item, openId)}
      source={sourceOf(latest)}
      summary={summary}
    >
      {summary ? (
        <Icon
          className="shrink-0 text-icon"
          glyph={item.open ? chevronDownGlyph : chevronRightGlyph}
          size={12}
        />
      ) : (
        <RunBadge run={item.events} />
      )}
    </LogRow>
  );
}
