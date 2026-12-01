import {
  Popover,
  PopoverContent,
} from "@avazal/ui/components/overlays/popover";
import { NextSlots } from "@/components/triggers/editor/next-slots";
import { ScheduleWhen } from "@/components/triggers/editor/schedule-when";
import { phraseOfTime, timeOfPhrase } from "@/prompt/prompt-time";
import type { PromptInputEngine } from "@/prompt/use-prompt-input";

export function TimePicker({
  prompt,
  zone,
}: {
  readonly prompt: PromptInputEngine;
  readonly zone: string | null;
}) {
  const { actions, state } = prompt;
  const schedule = {
    ...timeOfPhrase(state.time?.getAttribute("data-label") ?? ""),
    reads: [],
  };
  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          actions.closeTime();
        }
      }}
      open={state.time !== null}
    >
      <PopoverContent
        align="start"
        anchor={state.time}
        className="flex w-88 flex-col gap-3 p-3"
        data-design="time-picker"
      >
        <ScheduleWhen
          onChange={(next) => actions.retime(phraseOfTime(next))}
          schedule={schedule}
          zone={zone}
        />
        {zone === null ? null : <NextSlots schedule={schedule} zone={zone} />}
      </PopoverContent>
    </Popover>
  );
}
