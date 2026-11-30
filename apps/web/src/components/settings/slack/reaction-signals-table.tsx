import type { ReactionSignalEvent } from "@avazal/schema/assistant/home";
import { Switch } from "@avazal/ui/components/inputs/switch";
import {
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useId } from "react";
import { EmojiChoice } from "@/components/settings/slack/emoji-choice";
import {
  SIGNAL_ROWS,
  signalEmoji,
  verbEmoji,
} from "@/components/settings/slack/reaction-rows";
import { ReactsAsToggle } from "@/components/settings/slack/reacts-as-toggle";
import { useReactionPrefs } from "@/components/settings/slack/use-reaction-prefs";

type SignalRow = (typeof SIGNAL_ROWS)[number];

function Lane({
  children,
  off = false,
}: {
  readonly children: ReactNode;
  readonly off?: boolean;
}) {
  return (
    <span className={cn("flex pl-3 transition-opacity", off && "opacity-45")}>
      {children}
    </span>
  );
}

export function ReactionSignalsTable() {
  const titleId = useId();
  const { setSignal, signals, triggers } = useReactionPrefs();
  const verbOwners = verbEmoji(triggers);
  const off = (event: ReactionSignalEvent) => !signals[event].enabled;
  const columns: readonly DataColumn<SignalRow>[] = [
    {
      id: "when",
      header: <span className="px-4">When</span>,
      cell: (row) => (
        <span className="flex flex-col px-4 py-2">
          <span className="font-medium text-ink text-label leading-4.5">
            {row.label}
          </span>
          <span className="text-ink-faint text-xs leading-4">
            {row.description}
          </span>
        </span>
      ),
    },
    {
      id: "emoji",
      header: <span className="pl-3">Emoji</span>,
      width: 72,
      cell: (row) => (
        <Lane off={off(row.key)}>
          <EmojiChoice
            label={row.label}
            onChange={(emoji) => setSignal(row.key, { emoji })}
            taken={new Map([...verbOwners, ...signalEmoji(signals, row.key)])}
            value={signals[row.key].emoji}
          />
        </Lane>
      ),
    },
    {
      id: "as",
      header: <span className="pl-3">Reacts as</span>,
      width: 136,
      cell: (row) => (
        <Lane off={off(row.key)}>
          <ReactsAsToggle
            label={row.label}
            onChange={(as) => setSignal(row.key, { as })}
            value={signals[row.key].as}
          />
        </Lane>
      ),
    },
    {
      id: "shared",
      header: <span className="pl-3">Shared channels</span>,
      width: 120,
      cell: (row) => (
        <Lane off={off(row.key)}>
          <Switch
            aria-label={`${row.label} · Shared channels`}
            checked={signals[row.key].sharedChannels}
            onCheckedChange={(sharedChannels) =>
              setSignal(row.key, { sharedChannels })
            }
            size="sm"
          />
        </Lane>
      ),
    },
    {
      id: "on",
      header: <span className="pl-3">On</span>,
      width: 56,
      cell: (row) => (
        <Lane>
          <Switch
            aria-label={`${row.label} · On`}
            checked={signals[row.key].enabled}
            onCheckedChange={(enabled) => setSignal(row.key, { enabled })}
            size="sm"
          />
        </Lane>
      ),
    },
  ];
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4 px-1">
        <h2 className="font-medium text-ink text-label leading-5" id={titleId}>
          Reactions
        </h2>
        <span className="text-ink-faint text-xs leading-4">
          Nothing shows on a message until you turn it on
        </span>
      </div>
      <DataTable<SignalRow>
        columns={columns}
        label="Reactions"
        rowKey={(row) => row.key}
        rows={SIGNAL_ROWS}
        variant="contained"
      />
    </section>
  );
}
