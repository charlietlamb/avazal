import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { ChatTeardropIcon, ClockIcon } from "@phosphor-icons/react";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { PinnedNote } from "@/components/triggers/compose/pinned-note";
import { ReadsField } from "@/components/triggers/editor/reads-field";
import { ScheduleWhen } from "@/components/triggers/editor/schedule-when";
import { TriggerWhen } from "@/components/triggers/editor/trigger-when";
import { WhenKindSwitch } from "@/components/triggers/editor/when-kind-switch";
import { SensitivitySlider } from "@/components/triggers/sensitivity-slider";
import {
  judges,
  type WhenValues,
  whenLabel,
  whenOf,
} from "@/triggers/trigger-compose";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";

const NOTE = "text-ink-muted text-xs leading-4";

export function WhenChip({ compose }: { readonly compose: TriggerCompose }) {
  const { actions, meta, state } = compose;
  const when = whenOf(state.values);
  const { byId, channels, fields } = meta.fields;
  const label = whenLabel(when, byId);
  const pinned = state.pinned.when !== undefined;
  const change = (next: Partial<WhenValues>) =>
    actions.pin("when", { ...when, ...next });
  const judged = judges(when.conditions);
  return (
    <Popover>
      <PopoverTrigger
        render={
          <ComposeChip
            aria-label="When"
            empty={label === null}
            icon={
              when.kind === "schedule" ? <ClockIcon /> : <ChatTeardropIcon />
            }
            pinned={pinned}
          >
            {label ?? "When?"}
          </ComposeChip>
        }
      />
      <PopoverContent
        align="start"
        className="flex w-96 flex-col"
        data-design="when-popover"
      >
        <div className="flex flex-col gap-3 p-3">
          <WhenKindSwitch
            kind={when.kind}
            onChange={(kind) => change({ kind })}
          />
          {when.kind === "message" ? (
            <>
              <TriggerWhen
                byId={byId}
                fields={fields}
                onChange={(conditions) => change({ conditions })}
                when={when.conditions}
              />
              {judged ? (
                <SensitivitySlider
                  onChange={(sensitivity) => change({ sensitivity })}
                  value={when.sensitivity}
                />
              ) : (
                <p className={NOTE}>
                  Runs on every new message. To narrow it, say so in your words,
                  like “only launches”.
                </p>
              )}
            </>
          ) : (
            <>
              <ScheduleWhen
                onChange={(schedule) => change({ schedule })}
                schedule={when.schedule}
                zone={meta.zone}
              />
              <ReadsField
                channels={channels}
                onChange={(reads) =>
                  change({ schedule: { ...when.schedule, reads } })
                }
                reads={when.schedule.reads}
              />
            </>
          )}
        </div>
        {pinned ? <PinnedNote onUnpin={() => actions.unpin("when")} /> : null}
      </PopoverContent>
    </Popover>
  );
}
