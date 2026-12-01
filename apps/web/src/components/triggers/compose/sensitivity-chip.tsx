import type { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import type { PastMatchLevels } from "@avazal/schema/ambient/triggers/past-match";
import { TriggerConditions } from "@avazal/schema/ambient/triggers/trigger";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { cn } from "@avazal/ui/lib/utils";
import { GaugeIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Option, Schema } from "effect";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { PinnedNote } from "@/components/triggers/compose/pinned-note";
import { SensitivitySlider } from "@/components/triggers/sensitivity-slider";
import {
  CAUGHT_SPAN,
  caughtCount,
  LEVEL_HINT,
  LEVEL_LABEL,
  LEVELS,
} from "@/triggers/sensitivity";
import { matchLevelsQuery } from "@/triggers/triggers-queries";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";

const asConditions = Schema.decodeUnknownOption(TriggerConditions);

function LevelRows({
  levels,
  value,
}: {
  readonly levels: PastMatchLevels | undefined;
  readonly value: TriggerSensitivity;
}) {
  return (
    <ul className="flex flex-col gap-1.5" data-design="sensitivity-levels">
      {LEVELS.map((level) => (
        <li
          className={cn(
            "flex items-baseline gap-2 text-xs leading-4",
            level === value ? "text-ink" : "text-ink-muted"
          )}
          key={level}
        >
          <span className="w-16 shrink-0 font-medium">
            {LEVEL_LABEL[level]}
          </span>
          <span className="min-w-0 flex-1">{LEVEL_HINT[level]}</span>
          {levels === undefined ? null : (
            <span className="shrink-0 text-ink-faint tabular-nums">
              {caughtCount(levels, level)}
            </span>
          )}
        </li>
      ))}
      {levels === undefined ? null : (
        <li className="text-ink-faint text-xs leading-4">
          Counts are {CAUGHT_SPAN}
        </li>
      )}
    </ul>
  );
}

function CountedLevels({
  conditions,
  value,
}: {
  readonly conditions: TriggerConditions;
  readonly value: TriggerSensitivity;
}) {
  const levels = useQuery(matchLevelsQuery({ when: conditions })).data;
  return <LevelRows levels={levels} value={value} />;
}

export function SensitivityChip({
  compose,
}: {
  readonly compose: TriggerCompose;
}) {
  const { actions, state } = compose;
  const { conditions, sensitivity } = state.values;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <ComposeChip
            aria-label="Sensitivity"
            empty={false}
            icon={<GaugeIcon />}
            pinned={state.pinnedSensitivity}
          >
            {LEVEL_LABEL[sensitivity]}
          </ComposeChip>
        }
      />
      <PopoverContent
        align="start"
        className="flex w-80 flex-col"
        data-design="sensitivity-popover"
      >
        <div className="flex flex-col gap-3 p-3">
          <SensitivitySlider
            onChange={actions.pinSensitivity}
            value={sensitivity}
          />
          {Option.match(asConditions(conditions), {
            onNone: () => <LevelRows levels={undefined} value={sensitivity} />,
            onSome: (when) => (
              <CountedLevels conditions={when} value={sensitivity} />
            ),
          })}
        </div>
        {state.pinnedSensitivity ? (
          <PinnedNote onUnpin={actions.unpinSensitivity} />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
